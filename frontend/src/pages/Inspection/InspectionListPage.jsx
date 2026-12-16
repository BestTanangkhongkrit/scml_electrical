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
  User, Building, MapPin, Zap, Tag, Cloud, Filter, Calendar, Layers, Check, XCircle, Pencil, Trash2, History, RotateCcw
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
  const { departments } = useDepartments()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const isAdmin = user?.role === 'admin'
  const isDeptScopedRep = Boolean(user?.role === 'representative' && user?.department)

  const [activeTab, setActiveTab] = useState(() => (searchParams.get('tab') === 'daily' ? 'daily' : 'list'))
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
  const [showEquipPicker, setShowEquipPicker] = useState(false)
  const [equipSearch, setEquipSearch] = useState('')
  const [pickerStatusFilter, setPickerStatusFilter] = useState('all')
  const [allowCrossDeptPicker, setAllowCrossDeptPicker] = useState(false)
  const [pickerDeptFilter, setPickerDeptFilter] = useState('')
  const [currentMonthInsps, setCurrentMonthInsps] = useState([])
  const [dailyTypeNames, setDailyTypeNames] = useState(['เครนและรอก'])
  const [reinspectTarget, setReinspectTarget] = useState(null)
  const [crossDeptTarget, setCrossDeptTarget] = useState(null)
  const [photoViewer, setPhotoViewer] = useState(null) // { equipment, initialIndex }

  const handleTabChange = (tab) => {
    setActiveTab(tab)
    if (tab === 'daily') {
      setSearchParams({ tab: 'daily' })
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
      const currentMonth = getCurrentMonth()
      const eqParams = {}
      const inspParams = { month: currentMonth }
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
  const isEquipCheckedForCurrentPeriod = (eq) => {
    const entry = currentMonthMap.get(String(eq._id || eq.id))
    if (!entry) return false
    return isDailyEquipment(eq, dailyTypeNames)
      ? entry.datesSet.has(pickerTodayDate)
      : Boolean(entry.latest)
  }

  // Equipment available for inspection (scoped to own dept by default unless cross-dept mode is toggled ON)
  const baseSelectableEquip = equipmentList.filter(eq => {
    if (isDeptScopedRep && !allowCrossDeptPicker && eq.department !== user.department) {
      return false
    }
    if (allowCrossDeptPicker && pickerDeptFilter && eq.department !== pickerDeptFilter) {
      return false
    }
    const q = equipSearch.trim().toLowerCase()
    if (!q) return true
    return [
      eq.assetId,
      eq.name,
      eq.type,
      eq.subDepartment,
      eq.workZone,
      eq.location,
      eq.responsibleArea,
      eq.serialNumber,
      eq.responsiblePerson,
      eq.responsiblePosition
    ].some(v => v?.toLowerCase().includes(q))
  })
  const pickerInspectedCount = baseSelectableEquip.filter(eq => !eq.isSuspended && isEquipCheckedForCurrentPeriod(eq)).length
  const pickerPendingCount = baseSelectableEquip.filter(eq => !eq.isSuspended && !isEquipCheckedForCurrentPeriod(eq)).length
  const selectableEquip = baseSelectableEquip.filter(eq => {
    if (pickerStatusFilter === 'pending') return !eq.isSuspended && !isEquipCheckedForCurrentPeriod(eq)
    if (pickerStatusFilter === 'inspected') return isEquipCheckedForCurrentPeriod(eq)
    return true
  })

  const hasDeptFilterDropdown = user?.role !== 'representative' || !user?.department || (activeTab === 'daily' && allowCrossDeptPicker)
  const hasPdSubFilters = deptFilter === 'PD' || user?.department === 'PD'
  const hasQaqcSubFilters = deptFilter === 'QAQC' || user?.department === 'QAQC'
  const hasSingleRowFreqSelect = !hasDeptFilterDropdown && !hasPdSubFilters && !hasQaqcSubFilters
  const filterControlCls =
    'w-full h-10 px-3 rounded-xl border border-gray-300 bg-white text-xs sm:text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'

  return (
    <div className="space-y-4 sm:space-y-5 max-w-6xl mx-auto pb-16">
      {/* Page Header & Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-gray-200/80 shadow-sm">
        <div>
          <h1 className="text-xl font-bold text-gray-900">หน้าตรวจเช็คเครื่องมืออุปกรณ์</h1>
          <p className="text-xs sm:text-sm text-gray-500">
            ระบบตรวจเช็คความปลอดภัยประจำเดือน พร้อมบันทึกภาพถ่ายหลักฐาน (SCML / JDE Peet's)
          </p>
        </div>

        <button
          onClick={() => setShowEquipPicker(true)}
          className="btn-primary py-3 px-5 rounded-2xl flex items-center justify-center gap-2 text-sm font-bold shadow-md shadow-blue-500/20"
        >
          <Plus className="w-5 h-5" />
          เริ่มตรวจเช็คเครื่องมืออุปกรณ์
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-gray-200/80 shadow-sm">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex lg:flex-wrap lg:items-center gap-2.5">
          <div className="relative col-span-2 sm:col-span-4 lg:flex-1 lg:min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            <input
              className={`${filterControlCls} pl-9`}
              placeholder="ค้นหาตามรหัสเครื่อง, ชื่อ, ผู้ตรวจ, พื้นที่..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <div className="col-span-1 lg:w-44">
            <input
              type="month"
              value={month}
              onChange={e => setMonth(e.target.value)}
              className={`${filterControlCls} appearance-none`}
            />
          </div>

          {hasDeptFilterDropdown && (
            <div className="col-span-1 lg:w-48">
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

          {activeTab === 'daily' && isDeptScopedRep && (
            <div className={hasDeptFilterDropdown ? 'col-span-2 sm:col-span-2 lg:w-auto' : 'col-span-1 sm:col-span-2 lg:w-auto'}>
              <button
                type="button"
                onClick={() => {
                  setAllowCrossDeptPicker(v => !v)
                  setDeptFilter('')
                  setPdSubFilter('')
                }}
                className={`w-full h-10 px-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  allowCrossDeptPicker
                    ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-xs'
                    : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-amber-50 hover:text-amber-800'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                <span className="truncate">{allowCrossDeptPicker ? 'โหมดตรวจแทน (เปิดอยู่)' : 'ตรวจแทนแผนกอื่น'}</span>
              </button>
            </div>
          )}

          {hasPdSubFilters && (
            <>
              <div className="col-span-1 lg:w-44">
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

              {activeTab === 'list' && (
                <div className="col-span-1 lg:w-44">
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
              <div className="col-span-1 lg:w-44">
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

              {activeTab === 'list' && pdSubFilter !== 'QA' && (
                <div className="col-span-1 lg:w-44">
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

          {activeTab === 'list' && (
            <>
              <div className="col-span-1 lg:w-36">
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

              <div className={`${hasSingleRowFreqSelect ? 'col-span-2 sm:col-span-2' : 'col-span-1'} lg:w-52`}>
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
      </div>

      {/* Mode Switch Tabs */}
      <div className="bg-white p-1.5 rounded-2xl border border-gray-200/80 shadow-sm grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => handleTabChange('list')}
          className={`w-full min-h-[44px] px-2.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 text-center ${
            activeTab === 'list'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-transparent text-gray-600 hover:bg-gray-50 hover:text-gray-900'
          }`}
        >
          <Zap className="w-4 h-4 flex-shrink-0" />
          <span className="leading-tight">รายการตรวจเช็ค ({filtered.length})</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('daily')}
          className={`w-full min-h-[44px] px-2.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 text-center ${
            activeTab === 'daily'
              ? 'bg-sky-600 text-white shadow-sm'
              : 'bg-transparent text-sky-900 hover:bg-sky-50'
          }`}
        >
          <Calendar className="w-4 h-4 flex-shrink-0" />
          <span className="leading-tight">สรุปรายวัน (เครนและรอก)</span>
        </button>
      </div>

      {/* Main Content: Daily-to-Monthly Crane Summary OR Monthly List */}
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
            ท่านสามารถกดปุ่ม "เริ่มตรวจเช็คเครื่องมืออุปกรณ์" เพื่อบันทึกผลการตรวจและถ่ายภาพสภาพเครื่องจริง
          </p>
          <button
            onClick={() => setShowEquipPicker(true)}
            className="btn-primary text-xs py-2 px-4 rounded-xl inline-flex items-center gap-1.5 mt-2"
          >
            <Plus className="w-4 h-4" /> เริ่มตรวจทันที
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

      {/* Equipment Picker Modal for Starting Inspection */}
      {showEquipPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="p-4 sm:p-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900 text-base">เลือกอุปกรณ์เพื่อตรวจเช็ค</h3>
                <p className="text-xs text-gray-500">แตะที่การ์ดเพื่อตรวจเช็ค หรือแตะที่รูปภาพเพื่อขยายดูขนาดเต็ม</p>
              </div>
              <button
                onClick={() => setShowEquipPicker(false)}
                className="text-gray-400 hover:text-gray-600 text-2xl font-bold w-8 h-8 rounded-full flex items-center justify-center"
              >
                &times;
              </button>
            </div>

            <div className="p-4 border-b border-gray-100 space-y-2.5">
              {isDeptScopedRep && (
                <div className={`p-2.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                  allowCrossDeptPicker
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-slate-50 border-gray-200 text-gray-700'
                }`}>
                  <div className="flex items-center gap-2">
                    <ShieldAlert className={`w-4 h-4 flex-shrink-0 ${allowCrossDeptPicker ? 'text-amber-600' : 'text-gray-500'}`} />
                    <span>
                      {allowCrossDeptPicker
                        ? `กำลังแสดงอุปกรณ์ทุกแผนก (ตรวจแทนในกรณีจำเป็น — ระบบจะเตือนยืนยันก่อนเข้าตรวจ)`
                        : `ปกติจะแสดงเฉพาะอุปกรณ์แผนก ${user.department}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAllowCrossDeptPicker(v => !v)
                      setPickerDeptFilter('')
                    }}
                    className={`px-3 py-1.5 rounded-xl font-bold border whitespace-nowrap transition-colors ${
                      allowCrossDeptPicker
                        ? 'bg-amber-600 text-white border-amber-600 hover:bg-amber-700'
                        : 'bg-white text-amber-800 border-amber-300 hover:bg-amber-50'
                    }`}
                  >
                    {allowCrossDeptPicker ? 'กลับไปดูเฉพาะแผนกฉัน' : 'กรณีจำเป็น: ตรวจแทนแผนกอื่น'}
                  </button>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  placeholder="ค้นหาตามรหัสเครื่อง (เช่น HR-001), หมายเลขเครื่อง, ชื่อ, พื้นที่, ผู้ดูแล..."
                  className="input text-sm flex-1"
                  value={equipSearch}
                  onChange={e => setEquipSearch(e.target.value)}
                />
                {allowCrossDeptPicker && (
                  <select
                    className="input text-xs sm:text-sm sm:w-52 bg-amber-50/40 border-amber-200"
                    value={pickerDeptFilter}
                    onChange={e => setPickerDeptFilter(e.target.value)}
                  >
                    <option value="">ทุกแผนก ({departments.length} แผนก)</option>
                    {departments.map(d => (
                      <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {[
                  { key: 'all', label: `ทั้งหมด (${baseSelectableEquip.length})` },
                  { key: 'pending', label: `ยังไม่ตรวจ (${pickerPendingCount})` },
                  { key: 'inspected', label: `ตรวจแล้ว (${pickerInspectedCount})` }
                ].map(tab => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setPickerStatusFilter(tab.key)}
                    className={`px-3 py-1 rounded-xl font-bold border transition-all ${
                      pickerStatusFilter === tab.key
                        ? tab.key === 'inspected'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : tab.key === 'pending'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-blue-600 text-white border-blue-600'
                        : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3.5 sm:p-4 overflow-y-auto space-y-2.5 flex-1">
              {selectableEquip.length === 0 ? (
                <div className="py-12 text-center text-xs text-gray-400">
                  ไม่พบเครื่องใช้ไฟฟ้าตามตัวกรองที่เลือก
                </div>
              ) : selectableEquip.map(eq => {
                const eqId = String(eq._id || eq.id)
                const entry = currentMonthMap.get(eqId)
                const latestInsp = entry?.latest || null
                const isDaily = isDailyEquipment(eq, dailyTypeNames)
                const alreadyChecked = isEquipCheckedForCurrentPeriod(eq)
                const isPassChecked = latestInsp?.overallResult !== 'fail'
                const isCrossDept = isCrossDeptEquipment(user, eq)

                return (
                <div
                  key={eqId}
                  onClick={() => {
                    if (eq.isSuspended) return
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
                    setShowEquipPicker(false)
                    navigate(`/inspection/new/${eqId}`)
                  }}
                  className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 group ${
                    eq.isSuspended
                      ? 'border-amber-200 bg-amber-50/40 opacity-75 cursor-not-allowed'
                      : alreadyChecked
                      ? (isPassChecked
                        ? 'border-emerald-300 bg-emerald-50/70 hover:border-emerald-500 hover:bg-emerald-50 cursor-pointer'
                        : 'border-rose-300 bg-rose-50/70 hover:border-rose-500 hover:bg-rose-50 cursor-pointer')
                      : 'border-gray-200 hover:border-blue-500 hover:bg-blue-50/40 cursor-pointer'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0 flex-1">
                    {eq.photos?.[0] && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setPhotoViewer({ equipment: eq, initialIndex: 0 })
                        }}
                        className="relative w-full h-44 sm:w-28 sm:h-28 md:w-32 md:h-32 rounded-2xl overflow-hidden border border-gray-200 bg-gray-100 flex-shrink-0 group/img shadow-xs"
                        title="แตะเพื่อดูรูปภาพขนาดใหญ่"
                      >
                        <img
                          src={resolveAssetUrl(eq.photos[0])}
                          alt={eq.name}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover/img:scale-[1.03] transition-transform duration-200"
                        />
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold flex items-center gap-1 backdrop-blur-xs">
                          <ZoomIn className="w-3 h-3" />
                          {eq.photos.length > 1 ? `${eq.photos.length} ภาพ` : 'ขยาย'}
                        </span>
                      </button>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`font-mono font-bold text-xs px-2 py-0.5 rounded-md ${
                          alreadyChecked
                            ? (isPassChecked ? 'text-emerald-800 bg-emerald-100' : 'text-rose-800 bg-rose-100')
                            : 'text-blue-700 bg-blue-100'
                        }`}>
                          {eq.assetId}
                        </span>
                        <span className={`font-bold text-sm ${
                          eq.isSuspended
                            ? 'text-gray-600'
                            : alreadyChecked
                            ? (isPassChecked ? 'text-emerald-950' : 'text-rose-950')
                            : 'text-gray-900 group-hover:text-blue-700 transition-colors'
                        }`}>
                          {eq.name}
                        </span>
                        {eq.isSuspended ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                            ⏸ งดใช้งานชั่วคราว
                          </span>
                        ) : alreadyChecked ? (
                          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full text-white ${
                            isPassChecked ? 'bg-emerald-600' : 'bg-rose-600'
                          }`}>
                            {isPassChecked ? <CheckCircle className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                            {isDaily
                              ? (isPassChecked ? 'ตรวจแล้ววันนี้ (ผ่าน)' : 'ตรวจแล้ววันนี้ (ไม่ผ่าน)')
                              : (isPassChecked ? 'ตรวจแล้วเดือนนี้ (ผ่าน)' : 'ตรวจแล้วเดือนนี้ (ไม่ผ่าน)')}
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                            {isDaily && entry?.count > 0
                              ? `ตรวจเดือนนี้ ${entry.count} วัน (วันนี้ยังไม่ตรวจ)`
                              : 'ยังไม่ตรวจเดือนนี้'}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>ประเภท: {eq.type}</span>
                        <span>·</span>
                        <span>แผนก: {eq.department}{formatPdLocationLabel(eq) ? ` · ${formatPdLocationLabel(eq)}` : ''}</span>
                        {isCrossDept && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                            ข้ามแผนก ({eq.department})
                          </span>
                        )}
                        {isDaily && (
                          <>
                            <span>·</span>
                            <span className="text-sky-700 font-semibold">ตรวจรายวัน</span>
                          </>
                        )}
                        {eq.serialNumber && (
                          <>
                            <span>·</span>
                            <span>S/N: {eq.serialNumber}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>พื้นที่: {eq.responsibleArea || eq.location || '-'}</span>
                        {eq.responsiblePerson && (
                          <>
                            <span>·</span>
                            <span>
                              ผู้ดูแล: {eq.responsiblePerson}
                              {eq.responsiblePosition ? ` (${eq.responsiblePosition})` : ''}
                            </span>
                          </>
                        )}
                      </div>
                      {alreadyChecked && latestInsp && (
                        <div className={`text-[11px] font-medium mt-1 ${isPassChecked ? 'text-emerald-700' : 'text-rose-700'}`}>
                          ตรวจล่าสุด: {formatDate(latestInsp.submittedAt)} · โดย {latestInsp.inspectorName || '-'}
                          {entry?.latestEdit ? ` · แก้ไขล่าสุด ${formatDate(entry.latestEdit.editedAt)}` : ''}
                        </div>
                      )}
                    </div>
                  </div>

                  {eq.isSuspended ? (
                    <span className="text-xs font-semibold text-amber-700 bg-amber-100 px-3 py-2 rounded-xl whitespace-nowrap text-center">
                      งดใช้งานชั่วคราว
                    </span>
                  ) : alreadyChecked ? (
                    <span className={`w-full sm:w-auto text-xs font-bold px-3.5 py-2 rounded-xl transition-all whitespace-nowrap inline-flex items-center justify-center gap-1 border bg-white ${
                      isPassChecked
                        ? 'text-emerald-700 border-emerald-300 group-hover:bg-emerald-600 group-hover:text-white'
                        : 'text-rose-700 border-rose-300 group-hover:bg-rose-600 group-hover:text-white'
                    }`}>
                      <RotateCcw className="w-3.5 h-3.5" /> ตรวจซ้ำ
                    </span>
                  ) : (
                    <span className="w-full sm:w-auto text-center text-xs font-bold text-blue-600 bg-blue-50 group-hover:bg-blue-600 group-hover:text-white px-3.5 py-2 rounded-xl transition-all whitespace-nowrap">
                      ตรวจเครื่องนี้ →
                    </span>
                  )}
                </div>
                )
              })}
            </div>
          </div>
        </div>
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
          setShowEquipPicker(false)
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
          setShowEquipPicker(false)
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

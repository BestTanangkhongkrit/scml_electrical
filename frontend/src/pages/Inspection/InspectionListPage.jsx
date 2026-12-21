import { useState, useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import api, { resolveAssetUrl } from '../../utils/api'
import { useAuth } from '../../contexts/AuthContext'
import toast from 'react-hot-toast'
import InspectionEditModal, { confirmAndDeleteInspection } from '../../components/InspectionEditModal'
import InspectionEditHistoryBox from '../../components/InspectionEditHistoryBox'
import ReinspectConfirmModal from '../../components/ReinspectConfirmModal'
import CrossDeptInspectModal, { isCrossDeptEquipment, isUnauthorizedCrossDeptInspection } from '../../components/CrossDeptInspectModal'
import EquipmentPhotoViewerModal from '../../components/EquipmentPhotoViewerModal'
import InspectionPhotoPair from '../../components/InspectionPhotoPair'
import EquipmentHiddenDetailsToggle from '../../components/EquipmentHiddenDetailsToggle'
import { useEquipmentDisplay } from '../../contexts/EquipmentDisplayContext'
import { useCustomization } from '../../contexts/CustomizationContext'
import { canUserCrossDepartmentInspect, isDepartmentScopedRole } from '../../utils/permissions'
import {
  buildMonthlyInspectionMap,
  getInspectionEquipId,
  getInspectionActivityMs,
  collectInspectionPhotos
} from '../../utils/inspectionStatus'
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
  Pencil, Trash2, RotateCcw, Clock, Wrench, PowerOff,
  ChevronLeft, ChevronRight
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
            <div className="space-y-2">
              {item.checklist?.map((c, i) => {
                const itemPhotos = Array.isArray(c?.photos) ? c.photos.filter(Boolean) : []
                return (
                <div
                  key={i}
                  className={`p-2.5 rounded-xl text-xs sm:text-sm border space-y-2 ${
                    c.status === 'pass'
                      ? 'bg-green-50/60 border-green-100 text-green-900'
                      : c.status === 'fail'
                      ? 'bg-red-50 border-red-200 text-red-900'
                      : 'bg-gray-50 border-gray-100 text-gray-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium pr-2">{i + 1}. {c.item}</span>
                    <span className={`font-bold px-2 py-0.5 rounded-lg text-xs flex-shrink-0 ${
                      c.status === 'pass' ? 'bg-green-600 text-white' : c.status === 'fail' ? 'bg-red-600 text-white' : 'bg-gray-300 text-gray-700'
                    }`}>
                      {c.status === 'pass' ? 'ผ่าน' : c.status === 'fail' ? 'ไม่ผ่าน' : 'N/A'}
                    </span>
                  </div>
                  {c.note && (
                    <div className="text-xs text-red-700 bg-white/85 border border-red-200/70 rounded-lg px-2 py-1">
                      หมายเหตุ: {c.note}
                    </div>
                  )}
                  {c.photoUnavailable && itemPhotos.length === 0 && (
                    <div className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 inline-flex items-center gap-1.5">
                      <span>📷 ไม่สามารถถ่ายรูปได้{c.photoUnavailableReason ? `: ${c.photoUnavailableReason}` : ''}</span>
                    </div>
                  )}
                  {itemPhotos.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {itemPhotos.map((src, pi) => {
                        const resolved = resolveAssetUrl(src)
                        return (
                          <button
                            key={pi}
                            type="button"
                            onClick={() => onPreviewPhoto?.(itemPhotos, `${equipName} — ข้อที่ ${i + 1}`)}
                            className="w-16 h-16 rounded-lg overflow-hidden border border-gray-200 bg-white hover:opacity-90 transition-opacity"
                            title="คลิกเพื่อดูรูปขนาดใหญ่"
                          >
                            <img src={resolved} alt={`${c.item}-${pi + 1}`} className="w-full h-full object-cover" />
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
                )
              })}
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
                  : collectInspectionPhotos(item)
              }
              onPreview={(photos, label) => onPreviewPhoto?.(photos, `${equipName} (${label})`)}
            />

            {/* After Photos (Primary Gallery) */}
            {item.photosAfter?.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                <div className="text-xs font-semibold text-gray-700">📷 ภาพถ่ายการตรวจเพิ่มเติม ({item.photosAfter.length} ภาพ):</div>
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
            ) : collectInspectionPhotos(item).length > 0 ? (
              <div className="text-xs text-blue-700 bg-blue-50/70 border border-blue-100 rounded-xl px-3 py-2">
                📷 มีภาพถ่ายประกอบรายข้อทั้งหมด {collectInspectionPhotos(item).length} ภาพ (ดูรายข้อได้ที่รายการตรวจสอบด้านบน)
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
  const { isFieldVisible } = useEquipmentDisplay()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const isAdmin = user?.role === 'admin'
  const isGuest = user?.role === 'guest'
  const { customization } = useCustomization()
  const uiBtns = customization?.labelsAndSymbols?.uiButtons || {}
  const resSyms = customization?.labelsAndSymbols?.inspectionResults || {}
  const listWidthCls = customization?.theme?.layoutWidth === 'wide' ? 'max-w-full' : 'max-w-6xl'
  const canCrossDeptInspect = canUserCrossDepartmentInspect(user)
  const isDeptScopedRep = Boolean(isDepartmentScopedRole(user?.role) && user?.department)
  const isRestrictedUser = Boolean(user?.role !== 'admin' && user?.department && (isDepartmentScopedRole(user?.role) || !canCrossDeptInspect))

  const [activeTab, setActiveTab] = useState(() => (searchParams.get('tab') === 'daily' ? 'daily' : 'list'))
  const [selectedTypeTab, setSelectedTypeTab] = useState('')
  const [dailySummary, setDailySummary] = useState(null)
  const [loadingDaily, setLoadingDaily] = useState(false)
  const [equipmentList, setEquipmentList] = useState([])
  const [loading, setLoading] = useState(true)
  const [month, setMonth] = useState(getCurrentMonth())
  const [deptFilter, setDeptFilter] = useState('')
  const [pdSubFilter, setPdSubFilter] = useState('')
  const [pdZoneFilter, setPdZoneFilter] = useState('')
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
  const typeTabStripRef = useRef(null)
  const [tabScrollState, setTabScrollState] = useState({ canScrollLeft: false, canScrollRight: false })

  const updateTabScrollState = () => {
    const el = typeTabStripRef.current
    if (!el) return
    const canScrollLeft = el.scrollLeft > 4
    const canScrollRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
    setTabScrollState(prev =>
      prev.canScrollLeft === canScrollLeft && prev.canScrollRight === canScrollRight
        ? prev
        : { canScrollLeft, canScrollRight }
    )
  }

  const scrollTypeTabs = (deltaX) => {
    const el = typeTabStripRef.current
    if (!el) return
    el.scrollBy({ left: deltaX, behavior: 'smooth' })
  }

  const handleTabChange = (tab, typeTab = '', btnEl = null) => {
    setActiveTab(tab)
    if (tab === 'list') {
      setSelectedTypeTab(typeTab)
      setSearchParams({})
    } else {
      setSelectedTypeTab('')
      setSearchParams({ tab: 'daily' })
    }
    if (btnEl?.scrollIntoView) {
      btnEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    }
  }

  const load = () => loadEquipment()

  const effectiveCrossDeptPicker = allowCrossDeptPicker && canCrossDeptInspect

  const loadDailySummary = async () => {
    setLoadingDaily(true)
    try {
      const params = new URLSearchParams({ month })
      if (deptFilter) params.set('department', deptFilter)
      if (pdSubFilter) params.set('subDepartment', pdSubFilter)
      if (isDeptScopedRep && effectiveCrossDeptPicker) params.set('forInspection', '1')
      const res = await api.get(`/inspections/daily-monthly-summary?${params}`)
      setDailySummary(res.data)
    } catch {
      setDailySummary(null)
    } finally {
      setLoadingDaily(false)
    }
  }

  const loadEquipment = async () => {
    setLoading(true)
    try {
      const eqParams = {}
      const inspParams = { month }
      if (isDeptScopedRep && effectiveCrossDeptPicker) {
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
    } catch {
      // ignore transient errors
    } finally {
      setLoading(false)
    }
  }

  const userCanCrossDept =
    user?.role === 'admin' ||
    !user?.department ||
    (Boolean(user?.canCrossDepartmentInspect) &&
      (!user?.permissionExpiries?.canCrossDepartmentInspect ||
        Date.parse(user.permissionExpiries.canCrossDepartmentInspect) > Date.now()))

  useEffect(() => {
    if (!userCanCrossDept && allowCrossDeptPicker) {
      setAllowCrossDeptPicker(false)
      if (deptFilter && user?.department && deptFilter !== user.department) {
        setDeptFilter('')
      }
      return
    }
    loadEquipment()
  }, [month, deptFilter, pdSubFilter, pdZoneFilter, allowCrossDeptPicker, userCanCrossDept])

  useEffect(() => {
    if (activeTab === 'daily') {
      loadDailySummary()
    }
  }, [activeTab, month, deptFilter, pdSubFilter, allowCrossDeptPicker, userCanCrossDept])

  useEffect(() => {
    const el = typeTabStripRef.current
    const handleWheel = (e) => {
      if (!el || el.scrollWidth <= el.clientWidth) return
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault()
        el.scrollLeft += e.deltaY
      }
    }
    const rafId = window.requestAnimationFrame(updateTabScrollState)
    window.addEventListener('resize', updateTabScrollState)
    if (el) el.addEventListener('wheel', handleWheel, { passive: false })
    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', updateTabScrollState)
      if (el) el.removeEventListener('wheel', handleWheel)
    }
  }, [equipmentList.length, deptFilter, pdSubFilter, pdZoneFilter, allowCrossDeptPicker])

  const currentMonthMap = buildMonthlyInspectionMap(currentMonthInsps)

  // Latest inspection photo map per equipment (prioritizing photosAfter, per-item checklist photos, or legacy photosBefore)
  const latestPhotoByEquip = new Map()
  const sortedPhotoCandidates = [...currentMonthInsps].sort(
    (a, b) => getInspectionActivityMs(b) - getInspectionActivityMs(a)
  )
  for (const log of sortedPhotoCandidates) {
    const eqId = getInspectionEquipId(log)
    if (!eqId || latestPhotoByEquip.has(eqId)) continue
    const photos = collectInspectionPhotos(log)
    if (photos.length > 0) {
      latestPhotoByEquip.set(eqId, photos)
    }
  }
  const getLatestInspectPhotosForItem = (item) => {
    const eqId = getInspectionEquipId(item)
    const fromEquipMap = eqId ? latestPhotoByEquip.get(eqId) : null
    if (fromEquipMap && fromEquipMap.length > 0) return fromEquipMap
    return collectInspectionPhotos(item)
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

  // Equipment scoped by department & sub-unit (drives tab 1 total, per-type tabs 2..N, and daily count)
  const baseScopeEquip = equipmentList.filter(eq => {
    if (user?.role !== 'admin' && !user?.department && !canCrossDeptInspect) {
      return false
    }
    if (isRestrictedUser && !effectiveCrossDeptPicker && eq.department !== user.department) {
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
    return true
  })

  // Group equipment types present inside current department/scope only (for tabs 2, 3, 4...)
  const typeCountMap = new Map()
  for (const eq of baseScopeEquip) {
    const typeName = String(eq.type || eq.equipmentCategory || '').trim() || 'ไม่ระบุประเภท'
    typeCountMap.set(typeName, (typeCountMap.get(typeName) || 0) + 1)
  }
  const equipmentTypeTabs = [...typeCountMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], 'th'))
    .map(([type, count], idx) => ({
      number: idx + 2,
      type,
      count
    }))
  const effectiveTypeTab = equipmentTypeTabs.some(t => t.type === selectedTypeTab) ? selectedTypeTab : ''

  const baseTotalEquipCount = baseScopeEquip.length
  const dailyEquipCount = baseScopeEquip.filter(eq => isDailyEquipment(eq, dailyTypeNames)).length
  const dailyTabNumber = equipmentTypeTabs.length + 2

  // Equipment filtered by selected type tab (used for KPI cards, segmented pills & cards)
  const baseSelectableEquip = effectiveTypeTab
    ? baseScopeEquip.filter(eq => (String(eq.type || eq.equipmentCategory || '').trim() || 'ไม่ระบุประเภท') === effectiveTypeTab)
    : baseScopeEquip

  const totalEquipCount = baseSelectableEquip.length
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
    if (isGuest) {
      toast('โหมดเยี่ยมชม (Guest Mode) สามารถดูข้อมูลได้อย่างเดียว')
      return
    }
    if (!eq || eq.isSuspended) return
    if (isUnauthorizedCrossDeptInspection(user, eq)) {
      toast.error('บัญชีของคุณไม่ได้รับสิทธิ์ให้ตรวจเช็คอุปกรณ์ข้ามแผนก กรุณาติดต่อ Admin เพื่อเปิดสิทธิ์')
      return
    }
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

  const hasDeptFilterDropdown =
    isGuest ||
    user?.role === 'admin' ||
    (canCrossDeptInspect && (user?.role === 'she' || !user?.department || effectiveCrossDeptPicker))
  const hasPdSubFilters = deptFilter === 'PD' || (!effectiveCrossDeptPicker && user?.department === 'PD')
  const hasQaqcSubFilters = deptFilter === 'QAQC' || (!effectiveCrossDeptPicker && user?.department === 'QAQC')
  const filterControlCls =
    'w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'

  const activeScopeLabel =
    effectiveTypeTab ||
    deptFilter ||
    (isRestrictedUser && !effectiveCrossDeptPicker ? user?.department : 'ทุกแผนก')

  const statusFilterOptions = [
    {
      key: 'all',
      cardTitle: `ทั้งหมด (${activeScopeLabel})`,
      pillLabel: `ทั้งหมด (${totalEquipCount})`,
      count: totalEquipCount,
      icon: null,
      iconInactiveCls: 'text-slate-400',
      iconActiveCls: 'text-slate-300'
    },
    {
      key: 'inspected',
      cardTitle: 'ตรวจแล้ว',
      pillLabel: `ตรวจแล้ว (${pickerInspectedCount})`,
      count: pickerInspectedCount,
      icon: CheckCircle,
      iconInactiveCls: 'text-emerald-600',
      iconActiveCls: 'text-emerald-400'
    },
    {
      key: 'pending',
      cardTitle: 'ยังไม่ตรวจ',
      pillLabel: `ยังไม่ตรวจ (${pickerPendingCount})`,
      count: pickerPendingCount,
      icon: Clock,
      iconInactiveCls: 'text-amber-500',
      iconActiveCls: 'text-amber-300'
    },
    {
      key: 'defect',
      cardTitle: 'พบปัญหา',
      pillLabel: `พบปัญหา (${pickerDefectCount})`,
      count: pickerDefectCount,
      icon: AlertTriangle,
      iconInactiveCls: 'text-rose-500',
      iconActiveCls: 'text-rose-400'
    },
    {
      key: 'repaired',
      cardTitle: 'แก้ไขแล้ว',
      pillLabel: `แก้ไขแล้ว (${pickerRepairedCount})`,
      count: pickerRepairedCount,
      icon: Wrench,
      iconInactiveCls: 'text-blue-600',
      iconActiveCls: 'text-blue-300'
    },
    {
      key: 'suspended',
      cardTitle: 'งดใช้งาน',
      pillLabel: `งดใช้งาน (${pickerSuspendedCount})`,
      count: pickerSuspendedCount,
      icon: PowerOff,
      iconInactiveCls: 'text-slate-500',
      iconActiveCls: 'text-slate-300'
    }
  ]

  return (
    <div className={`space-y-4 ${listWidthCls} mx-auto pb-8`}>
      {/* Top Horizontal Underline Tabs: 1. All -> 2..N Department Types -> Last: Daily Cranes & Hoists */}
      <div className="relative border-b border-slate-200 bg-white/95 rounded-t-2xl flex items-center">
        {tabScrollState.canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollTypeTabs(-240)}
            className="hidden sm:flex items-center justify-center w-8 h-8 ml-1.5 rounded-full bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 shadow-xs flex-shrink-0 z-10 transition-colors"
            title="เลื่อนดูแท็บด้านซ้าย"
            aria-label="เลื่อนแท็บไปทางซ้าย"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        <div
          ref={typeTabStripRef}
          onScroll={updateTabScrollState}
          className="flex-1 min-w-0 flex items-center gap-5 sm:gap-6 px-3 sm:px-4 overflow-x-auto overflow-y-hidden touch-pan-x overscroll-x-contain scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <button
            type="button"
            onClick={(e) => handleTabChange('list', '', e.currentTarget)}
            className={`relative py-3.5 px-0.5 text-sm font-bold whitespace-nowrap flex items-center gap-2 transition-colors border-b-2 flex-shrink-0 ${
              activeTab === 'list' && !effectiveTypeTab
                ? 'border-blue-600 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>1. อุปกรณ์ทั้งหมด</span>
            <span
              className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                activeTab === 'list' && !effectiveTypeTab
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {baseTotalEquipCount}
            </span>
          </button>

          {equipmentTypeTabs.map(tab => {
            const isActive = activeTab === 'list' && effectiveTypeTab === tab.type
            return (
              <button
                key={tab.type}
                type="button"
                onClick={(e) => handleTabChange('list', tab.type, e.currentTarget)}
                className={`relative py-3.5 px-0.5 text-sm font-bold whitespace-nowrap flex items-center gap-2 transition-colors border-b-2 flex-shrink-0 ${
                  isActive
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <span>{tab.number}. {tab.type}</span>
                <span
                  className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                    isActive ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}

          <button
            type="button"
            onClick={(e) => handleTabChange('daily', '', e.currentTarget)}
            className={`relative py-3.5 px-0.5 text-sm font-bold whitespace-nowrap flex items-center gap-2 transition-colors border-b-2 flex-shrink-0 ${
              activeTab === 'daily'
                ? 'border-blue-600 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>{dailyTabNumber}. เครนและรอก รายวัน</span>
            <span
              className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                activeTab === 'daily' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {dailyEquipCount}
            </span>
          </button>
        </div>

        {tabScrollState.canScrollRight && (
          <button
            type="button"
            onClick={() => scrollTypeTabs(240)}
            className="hidden sm:flex items-center justify-center w-8 h-8 mr-1.5 rounded-full bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 shadow-xs flex-shrink-0 z-10 transition-colors"
            title="เลื่อนดูแท็บด้านขวา"
            aria-label="เลื่อนแท็บไปทางขวา"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* KPI Summary Cards (Equipment Check View — synced order & active dark state with pill bar) */}
      {activeTab === 'list' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
          {statusFilterOptions.map(opt => {
            const Icon = opt.icon
            const isActive = pickerStatusFilter === opt.key
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() =>
                  setPickerStatusFilter(prev =>
                    opt.key === 'all' ? 'all' : prev === opt.key ? 'all' : opt.key
                  )
                }
                className={`text-left rounded-2xl p-3.5 sm:p-4 transition-all border flex flex-col justify-between min-h-[84px] ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm ring-2 ring-blue-500/35'
                    : 'bg-white text-slate-900 border-slate-200/90 hover:border-blue-300'
                }`}
              >
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium min-w-0 ${
                    isActive ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {Icon && (
                    <Icon
                      className={`w-3.5 h-3.5 flex-shrink-0 ${
                        isActive ? opt.iconActiveCls : opt.iconInactiveCls
                      }`}
                    />
                  )}
                  <span className="truncate">{opt.cardTitle}</span>
                </span>
                <span
                  className={`text-2xl sm:text-3xl font-extrabold tracking-tight mt-1.5 ${
                    isActive ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {opt.count}
                </span>
              </button>
            )
          })}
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
                  setSelectedTypeTab('')
                  setPickerStatusFilter('all')
                }}
              >
                <option value="">ทุกแผนก ({departments.length} แผนก)</option>
                {departments.map(d => (
                  <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
                ))}
              </select>
            </div>
          )}

          {isDeptScopedRep && canCrossDeptInspect && (
            <div className={hasDeptFilterDropdown ? 'col-span-2 sm:w-auto' : 'col-span-1 sm:w-auto'}>
              <button
                type="button"
                onClick={() => {
                  setAllowCrossDeptPicker(v => !v)
                  setDeptFilter('')
                  setPdSubFilter('')
                  setPdZoneFilter('')
                  setSelectedTypeTab('')
                  setPickerStatusFilter('all')
                }}
                className={`w-full h-10 px-3.5 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  effectiveCrossDeptPicker
                    ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50 hover:text-amber-800'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                <span className="truncate">{effectiveCrossDeptPicker ? 'ตรวจข้ามแผนก (เปิดอยู่)' : 'ตรวจแทนแผนกอื่น'}</span>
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

        </div>

        {/* Segmented Status Pill Filter Strip */}
        {activeTab === 'list' && (
          <div className="bg-slate-100/95 border border-slate-200/80 p-1 rounded-2xl flex items-center gap-1 overflow-x-auto overflow-y-hidden touch-pan-x overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {statusFilterOptions.map(opt => {
              const Icon = opt.icon
              const active = pickerStatusFilter === opt.key
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setPickerStatusFilter(opt.key)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-all flex-shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  {Icon && (
                    <Icon
                      className={`w-3.5 h-3.5 flex-shrink-0 ${
                        active ? opt.iconActiveCls : opt.iconInactiveCls
                      }`}
                    />
                  )}
                  <span>{opt.pillLabel}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Main Content: Daily-to-Monthly Crane Summary OR Equipment Inspection Cards */}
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

                        const fullDailyEquip = equipmentList.find(e => String(e._id || e.id) === String(row.equipmentId)) || {
                          _id: row.equipmentId,
                          assetId: row.assetId,
                          name: row.name,
                          department: row.department,
                          subDepartment: row.subDepartment,
                          workZone: row.workZone,
                          type: row.type || 'เครนและรอก',
                          location: row.location,
                          responsiblePerson: row.responsiblePerson,
                          responsiblePosition: row.responsiblePosition,
                          responsibleArea: row.responsibleArea,
                          serialNumber: row.serialNumber
                        }
                        const showDailyAsset = isFieldVisible('assetId')
                        const showDailyName = isFieldVisible('name')
                        const showDailyLocation = isFieldVisible('location')
                        const showDailyRespPerson = isFieldVisible('responsiblePerson')

                        const openDailyRowInspect = async ({ dateKey, dateLabel, logEntry = null } = {}) => {
                          if (isGuest) {
                            if (logEntry?.id) {
                              try {
                                const res = await api.get(`/inspections/${logEntry.id}`)
                                if (res.data?.data) setSelected(res.data.data)
                              } catch {
                                toast('โหมดเยี่ยมชมสามารถดูข้อมูลได้เท่านั้น')
                              }
                            } else {
                              toast('โหมดเยี่ยมชม (Guest Mode) สามารถดูข้อมูลได้อย่างเดียว')
                            }
                            return
                          }
                          if (row.isSuspended) return
                          const rowEquip = {
                            _id: row.equipmentId,
                            id: row.equipmentId,
                            assetId: row.assetId,
                            name: row.name,
                            department: row.department
                          }
                          if (isUnauthorizedCrossDeptInspection(user, rowEquip)) {
                            toast.error('บัญชีของคุณไม่ได้รับสิทธิ์ให้ตรวจเช็คอุปกรณ์ข้ามแผนก กรุณาติดต่อ Admin เพื่อเปิดสิทธิ์')
                            return
                          }
                          const latestInspObj = logEntry ? {
                            overallResult: logEntry.status === 'fail' ? 'fail' : 'pass',
                            submittedAt: row.latestSubmittedAt || `${dateKey}T00:00:00`,
                            inspectorName: logEntry.inspectorName || ''
                          } : null
                          if (isCrossDeptEquipment(user, rowEquip)) {
                            setCrossDeptTarget({
                              equipment: rowEquip,
                              latestInspection: latestInspObj,
                              alreadyChecked: Boolean(logEntry),
                              dateKey,
                              ...(dateLabel ? { dateLabel } : {})
                            })
                            return
                          }
                          if (logEntry) {
                            setReinspectTarget({
                              equipment: rowEquip,
                              latestInspection: latestInspObj,
                              dateKey,
                              ...(dateLabel ? { dateLabel } : {})
                            })
                            return
                          }
                          navigate(`/inspection/new/${row.equipmentId}?date=${dateKey}`)
                        }

                        return (
                          <div key={row.equipmentId} className="p-3.5 sm:p-4 rounded-2xl border border-gray-200/90 bg-slate-50/50 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  {showDailyAsset && (
                                    <span className="font-mono font-extrabold text-blue-700 text-xs bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-200">
                                      {row.assetId}
                                    </span>
                                  )}
                                  {showDailyName && (
                                    <span className="font-bold text-sm text-gray-900">{row.name}</span>
                                  )}
                                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${statusPill.cls}`}>
                                    {statusPill.label}
                                  </span>
                                </div>
                                <div className="text-xs text-gray-500 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                                  {showDailyLocation && (
                                    <span>โซน: <strong className="text-gray-700">{row.workZone || row.location || 'Mixing'}</strong></span>
                                  )}
                                  {showDailyRespPerson && (
                                    <span>ผู้ดูแล: <strong className="text-gray-700">{row.responsiblePerson || '-'}</strong></span>
                                  )}
                                  <span>ตรวจแล้ว: <strong className="text-sky-700">{row.daysInspected} วัน</strong></span>
                                  <span className="text-emerald-700 font-semibold">ผ่าน {row.dailyPassCount} วัน</span>
                                  {row.dailyFailCount > 0 && (
                                    <span className="text-red-600 font-bold">ไม่ผ่าน {row.dailyFailCount} วัน</span>
                                  )}
                                </div>
                                <EquipmentHiddenDetailsToggle
                                  equipment={fullDailyEquip}
                                  onPreviewPhotos={(photos, initialIndex) =>
                                    setPhotoViewer({
                                      equipment: { assetId: row.assetId, name: `${row.name} (รูปอุปกรณ์)`, photos },
                                      initialIndex
                                    })
                                  }
                                />
                              </div>

                              {!isGuest && (
                                <button
                                  type="button"
                                  disabled={row.isSuspended}
                                  onClick={() => openDailyRowInspect({ dateKey: todayStr })}
                                  className={`text-xs font-bold py-2 px-3.5 rounded-xl whitespace-nowrap flex items-center gap-1.5 self-start sm:self-auto ${
                                    row.isSuspended
                                      ? 'bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed'
                                      : 'btn-primary'
                                  }`}
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  ตรวจวันนี้
                                </button>
                              )}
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
                                      onClick={() => openDailyRowInspect({ dateKey, dateLabel: dateKey, logEntry: log })}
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
                                        {!log ? '·' : log.status === 'fail' ? (resSyms.failSymbol || '✗') : (resSyms.passSymbol || '✓')}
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
      ) : (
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
            {(search || pickerStatusFilter !== 'all' || effectiveTypeTab || pdSubFilter || pdZoneFilter || deptFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setPickerStatusFilter('all')
                  setSelectedTypeTab('')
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
                  [eq.location || eq.responsibleArea, subLabel].filter(Boolean).join(' · ') || '-'
                const deptDisplay = getDeptName(eq.department)
                  ? `${eq.department} (${getDeptName(eq.department)})`
                  : (eq.department || '-')

                const noteBannerText = status.latestEdit?.editReason
                  ? `${status.latestEdit.editReason}${status.latestEdit.editedByName ? ` — โดย ${status.latestEdit.editedByName}` : ''}`
                  : (status.isRepaired
                      ? (status.latestInsp?.notes || status.latestInsp?.defectDescription || 'แก้ไขเรียบร้อยแล้ว')
                      : (status.latestInsp?.defectDescription || status.latestInsp?.notes || ''))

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

                const visibleLocationParts = []
                if (showLocation && eq.location) visibleLocationParts.push(eq.location)
                if (showRespArea && eq.responsibleArea && (!eq.location || !showLocation)) visibleLocationParts.push(eq.responsibleArea)
                if ((showLocation || showRespArea) && subLabel) visibleLocationParts.push(subLabel)
                const visibleLocationText = visibleLocationParts.join(' · ') || '-'
                const showPlaceCell = showLocation || showRespArea
                const showSpecGrid = showType || showPlaceCell || showDept || showSerial

                const previewPhotos = (showPhotos && eqPhotos.length > 0) ? eqPhotos : latestInspPhotos
                const previewLabel = (showPhotos && eqPhotos.length > 0) ? 'รูปอุปกรณ์' : 'รูปการตรวจเช็คล่าสุด'
                const visibleEquipPhotos = showPhotos ? eqPhotos : []
                const brandModelText = [eq.brand, eq.model].map(v => String(v || '').trim()).filter(Boolean).join(' · ')

                const cardTone = status.isSuspended
                  ? {
                      card: 'bg-slate-100/80 border-slate-200/90 shadow-xs',
                      specBox: 'bg-white/75 border-slate-200/70',
                      footer: 'border-slate-200/80'
                    }
                  : status.isDefect
                  ? {
                      card: 'bg-rose-50/85 border-rose-200 shadow-xs hover:shadow-md hover:border-rose-300',
                      specBox: 'bg-white/75 border-rose-100',
                      footer: 'border-rose-200/70'
                    }
                  : status.isRepaired || status.isPassed
                  ? {
                      card: 'bg-emerald-50/85 border-emerald-200 shadow-xs hover:shadow-md hover:border-emerald-300',
                      specBox: 'bg-white/75 border-emerald-100',
                      footer: 'border-emerald-200/70'
                    }
                  : {
                      card: 'bg-amber-50/85 border-amber-200 shadow-xs hover:shadow-md hover:border-amber-300',
                      specBox: 'bg-white/75 border-amber-100',
                      footer: 'border-amber-200/70'
                    }

                return (
                  <div
                    key={status.eqId}
                    className={`rounded-3xl border p-4 sm:p-5 transition-all flex flex-col justify-between gap-3.5 ${cardTone.card}`}
                  >
                    <div className="space-y-3">
                      {/* Card Header: Asset ID + Status Pill + Right Pill */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          {showAssetId && (
                            <span className="text-lg font-extrabold text-slate-900 tracking-tight font-mono">
                              {eq.assetId}
                            </span>
                          )}

                          {status.isSuspended ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-200/90 text-slate-700 border border-slate-300/80">
                              <PowerOff className="w-3 h-3" /> งดใช้งาน
                            </span>
                          ) : status.isDefect ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                              <AlertTriangle className="w-3 h-3" /> พบปัญหา
                            </span>
                          ) : status.isRepaired ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                              <CheckCircle className="w-3 h-3" /> แก้ไขแล้ว
                            </span>
                          ) : status.isPassed ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                              <CheckCircle className="w-3 h-3" />
                              {status.isDaily && isCurrentMonthSelected ? 'ตรวจแล้ววันนี้' : 'ตรวจแล้ว'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                              <Clock className="w-3 h-3" />
                              {status.isDaily && status.entry?.count > 0
                                ? `ตรวจ ${status.entry.count} วัน (วันนี้ยังไม่ตรวจ)`
                                : 'ยังไม่ตรวจ'}
                            </span>
                          )}
                        </div>

                        {status.isSuspended ? (
                          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/80 text-slate-500 border border-slate-200 whitespace-nowrap flex-shrink-0">
                            งดใช้งานชั่วคราว
                          </span>
                        ) : status.isCrossDept ? (
                          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/90 text-amber-800 border border-amber-300 whitespace-nowrap flex-shrink-0">
                            ข้ามแผนก
                          </span>
                        ) : status.isDaily ? (
                          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/90 text-blue-700 border border-blue-200 whitespace-nowrap flex-shrink-0">
                            รายวัน ({status.entry?.datesSet?.size || 0} วัน)
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/80 text-slate-600 border border-slate-200/80 whitespace-nowrap flex-shrink-0">
                            ปกติ
                          </span>
                        )}
                      </div>

                      {/* Equipment Name Row */}
                      {showName && (
                        <div className="flex items-start gap-1.5 text-sm">
                          <Zap className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                          <span className="text-slate-500 flex-shrink-0">ชื่ออุปกรณ์:</span>
                          <span className="font-semibold text-slate-800 break-words">{eq.name || '-'}</span>
                        </div>
                      )}

                      {/* Inner Spec Box */}
                      {showSpecGrid && (
                        <div className={`${cardTone.specBox} border rounded-2xl p-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs`}>
                          {showType && (
                            <div className="min-w-0">
                              <span className="text-slate-400">ประเภท:</span>
                              <p className="font-bold text-slate-800 mt-0.5 truncate">{eq.type || '-'}</p>
                            </div>
                          )}
                          {showPlaceCell && (
                            <div className="min-w-0">
                              <span className="text-slate-400 inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-slate-400 flex-shrink-0" /> สถานที่:
                              </span>
                              <p className="font-bold text-slate-800 mt-0.5 truncate" title={locationText}>{visibleLocationText}</p>
                            </div>
                          )}
                          {showDept && (
                            <div className="min-w-0">
                              <span className="text-slate-400">แผนก:</span>
                              <p className="font-bold text-slate-800 mt-0.5 truncate">{deptDisplay}</p>
                            </div>
                          )}
                          {showSerial && (
                            <div className="min-w-0">
                              <span className="text-slate-400">หมายเลขเครื่องจักรหรืออุปกรณ์:</span>
                              <p className="font-bold text-slate-800 mt-0.5 truncate">{eq.serialNumber || '-'}</p>
                            </div>
                          )}
                          {showBrandModel && brandModelText && (
                            <div className="min-w-0 col-span-2">
                              <span className="text-slate-400">ยี่ห้อ / รุ่น:</span>
                              <p className="font-bold text-slate-800 mt-0.5 truncate">{brandModelText}</p>
                            </div>
                          )}
                          {showNotes && eq.notes && (
                            <div className="min-w-0 col-span-2">
                              <span className="text-slate-400">รายละเอียดเพิ่มเติม:</span>
                              <p className="font-medium text-slate-800 mt-0.5 break-words">{eq.notes}</p>
                            </div>
                          )}
                        </div>
                      )}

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
                        {(showRespPerson || showRespPosition) && (
                          <p className="truncate">
                            ผู้ดูแลรับผิดชอบ:{' '}
                            {showRespPerson && (
                              <span className="font-medium text-slate-800">{eq.responsiblePerson || '-'}</span>
                            )}
                            {showRespPosition && eq.responsiblePosition ? (
                              <span className="text-slate-500">
                                {showRespPerson ? ` (${eq.responsiblePosition})` : eq.responsiblePosition}
                              </span>
                            ) : (!showRespPerson && showRespPosition ? (
                              <span className="text-slate-500">-</span>
                            ) : null)}
                          </p>
                        )}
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
                      {(visibleEquipPhotos.length > 0 || latestInspPhotos.length > 0) && (
                        <InspectionPhotoPair
                          equipmentPhotos={visibleEquipPhotos}
                          latestInspectionPhotos={latestInspPhotos}
                          onPreview={(photos, label) =>
                            setPhotoViewer({
                              equipment: { assetId: eq.assetId, name: label, photos },
                              initialIndex: 0
                            })
                          }
                        />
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

                    {/* Footer Toolbar & Primary CTA */}
                    <div className={`pt-3 border-t ${cardTone.footer} flex items-center justify-between gap-2`}>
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

                      {isGuest ? (
                        <span className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
                          <Eye className="w-3.5 h-3.5 text-amber-600" />
                          <span>ดูอย่างเดียว</span>
                        </span>
                      ) : status.isSuspended ? (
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
                              <span>{uiBtns.reinspectAction || 'ตรวจซ้ำ'}</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-4 h-4" />
                              <span>{uiBtns.inspectAction || 'ตรวจเช็คอุปกรณ์'}</span>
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

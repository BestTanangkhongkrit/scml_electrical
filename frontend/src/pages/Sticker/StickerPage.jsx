import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../utils/api'
import { useAuth } from '../../contexts/AuthContext'
import { useDepartments } from '../../contexts/DepartmentContext'
import { useCustomization } from '../../contexts/CustomizationContext'
import { canUserCrossDepartmentInspect } from '../../utils/permissions'
import { formatStickerUnitDisplay } from '../../utils/stickerUnits'
import { STICKER_STATUS_LABELS, getCurrentMonth, formatMonth, formatDate } from '../../utils/constants'
import toast from 'react-hot-toast'
import {
  Tag, CheckCircle, Stamp, Building, Clock, AlertTriangle,
  ChevronDown, ChevronUp, ClipboardCheck, ShieldCheck, Image, Trash2
} from 'lucide-react'

const WORKFLOW_BADGE_MAP = {
  no_equipment: { label: 'ยังไม่มีเครื่องใช้งาน', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  inspecting: { label: 'กำลังรอผู้ตรวจตรวจให้ครบ', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  has_defects: { label: 'มีเครื่องไม่ผ่านเกณฑ์', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  ready_for_rep: { label: 'ครบ 100% · รอตัวแทนแผนกขอเบิก', cls: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  pending: { label: STICKER_STATUS_LABELS.pending, cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  approved: { label: STICKER_STATUS_LABELS.approved, cls: 'bg-blue-100 text-blue-800 border-blue-200' },
  partial_affixed: { label: STICKER_STATUS_LABELS.partial_affixed, cls: 'bg-teal-50 text-teal-800 border-teal-200' },
  rejected: { label: STICKER_STATUS_LABELS.rejected, cls: 'bg-red-100 text-red-800 border-red-200' },
  affixed: { label: STICKER_STATUS_LABELS.affixed, cls: 'bg-green-100 text-green-800 border-green-200' }
}

export default function StickerPage() {
  const { user } = useAuth()
  const { departments, getDeptName, getDeptShortName } = useDepartments()
  const { customization, getRoleLabel, getStickerStatusLabel } = useCustomization()
  const navigate = useNavigate()
  const containerWidthCls = customization?.theme?.layoutWidth === 'wide' ? 'max-w-full' : 'max-w-6xl'

  const canCrossDeptInspect = canUserCrossDepartmentInspect(user)
  const canSeeOtherDeptButtons = user.role === 'admin' || canCrossDeptInspect || !user?.department
  const visibleDepartments = canSeeOtherDeptButtons
    ? departments
    : departments.filter(d => d.code === user.department)

  const [units, setUnits] = useState([])
  const [loading, setLoading] = useState(true)
  const [month, setMonth] = useState(getCurrentMonth())
  const [deptFilter, setDeptFilter] = useState('')
  const [requestingKey, setRequestingKey] = useState('')
  const [approvingId, setApprovingId] = useState('')
  const [approvalDrafts, setApprovalDrafts] = useState({})
  const [expandedUnits, setExpandedUnits] = useState({})

  const isAdminOrShe = user.role === 'admin' || user.role === 'she'
  const isRepresentative = user.role === 'representative'
  const isInspector = user.role === 'inspector'

  const load = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ month })
      if (deptFilter) params.set('department', deptFilter)
      const res = await api.get(`/stickers/readiness?${params}`)
      setUnits(res.data.units || [])
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถโหลดข้อมูลสติกเกอร์ได้')
    } finally {
      setLoading(false)
    }
  }

  const hasCrossDeptAccessNow =
    user?.role === 'admin' ||
    !user?.department ||
    (Boolean(user?.canCrossDepartmentInspect) &&
      (!user?.permissionExpiries?.canCrossDepartmentInspect ||
        Date.parse(user.permissionExpiries.canCrossDepartmentInspect) > Date.now()))

  useEffect(() => {
    if (!hasCrossDeptAccessNow && deptFilter && user?.department && deptFilter !== user.department) {
      setDeptFilter('')
      return
    }
    load()
  }, [month, deptFilter, hasCrossDeptAccessNow])

  const handleRequest = async (unit) => {
    setRequestingKey(unit.key)
    try {
      const res = await api.post('/stickers/request', {
        month,
        department: unit.department,
        subUnit: unit.subUnit
      })
      const qtySent = res.data?.data?.quantityRequested || unit.totalEquipment
      toast.success(`ส่งคำขอเบิกสติกเกอร์ ${unit.displayName} (${qtySent} ดวง) ไปยัง จป./Admin สำเร็จ`)
      load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาดในการขอเบิก')
    } finally {
      setRequestingKey('')
    }
  }

  const getApprovalDraft = (unit) => {
    const fallbackQty = String(unit.record?.quantityRequested || unit.totalEquipment || 1)
    return approvalDrafts[unit.key] || { mode: 'all', customQty: fallbackQty }
  }

  const updateApprovalDraft = (unitKey, patch, fallbackQty = '1') => {
    setApprovalDrafts(prev => ({
      ...prev,
      [unitKey]: {
        mode: 'all',
        customQty: String(fallbackQty),
        ...(prev[unitKey] || {}),
        ...patch
      }
    }))
  }

  const handleApprove = async (unit) => {
    const record = unit.record
    if (!record) return
    const id = record._id || record.id
    const draft = getApprovalDraft(unit)
    const mode = draft.mode || 'all'
    let payload = { approvalMode: mode }
    if (mode === 'custom') {
      const qty = Number(draft.customQty)
      if (!Number.isInteger(qty) || qty < 1) {
        toast.error('กรุณาระบุจำนวนสติกเกอร์เป็นตัวเลขจำนวนเต็มตั้งแต่ 1 ดวงขึ้นไป')
        return
      }
      payload = { approvalMode: 'custom', quantityApproved: qty }
    }

    setApprovingId(id)
    try {
      const res = await api.patch(`/stickers/${id}/approve`, payload)
      const approvedNum = res.data?.data?.quantityApproved ?? record.quantityRequested
      toast.success(`อนุมัติสติกเกอร์ ${unit.displayName} จำนวน ${approvedNum} ดวง สำเร็จ`)
      load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาดในการอนุมัติ')
    } finally {
      setApprovingId('')
    }
  }

  const handleResetSticker = async (id, label) => {
    if (!confirm(`ต้องการล้างสถานะการเบิกสติกเกอร์ของ ${label} เพื่อเริ่มขอเบิกใหม่ใช่หรือไม่?`)) return
    try {
      await api.delete(`/stickers/${id}`)
      toast.success(`ล้างสถานะคำขอสติกเกอร์ ${label} เรียบร้อยแล้ว`)
      load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถล้างสถานะสติกเกอร์ได้')
    }
  }

  const handleAffixed = async (id, label) => {
    if (!confirm(`ยืนยันว่าได้นำสติกเกอร์ไปติดที่เครื่องใช้ไฟฟ้า ${label} เรียบร้อยแล้ว?`)) return
    try {
      await api.patch(`/stickers/${id}/affixed`)
      toast.success(`ยืนยันการติดสติกเกอร์ ${label} เรียบร้อยแล้ว`)
      load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาด')
    }
  }

  const toggleExpandUnit = (key) => {
    setExpandedUnits(prev => ({ ...prev, [key]: !prev[key] }))
  }

  const roleBadgeLabel = getRoleLabel(user.role)

  return (
    <div className={`space-y-6 ${containerWidthCls} mx-auto pb-16`}>
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-gray-200/80 shadow-sm">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900">
              การเบิก-ติดสติกเกอร์ความปลอดภัย (Safety Stickers)
            </h1>
            <span className="bg-blue-100 text-blue-800 text-xs font-bold px-2.5 py-0.5 rounded-full">
              {canSeeOtherDeptButtons ? `ครบทั้ง ${departments.length} แผนก` : `แผนก ${user.department}`}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gray-500">
            ประจำเดือน {formatMonth(month)} · บังคับตรวจผ่านครบ 100% ทุกเครื่องในกลุ่มก่อนส่งขอเบิก (แยก PD1 / PD2 และ QA / QC1 / QC2)
          </p>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
            <span>บทบาทของคุณ: {roleBadgeLabel}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="month"
            value={month}
            onChange={e => setMonth(e.target.value)}
            className="input w-auto text-xs sm:text-sm py-2 font-semibold bg-gray-50"
          />
        </div>
      </div>

      {/* DEPARTMENTS STICKER STATUS STRIP */}
      <div className="bg-white p-5 rounded-3xl border border-gray-200/80 shadow-sm space-y-3">
        <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2">
          <Building className="w-4 h-4 text-blue-600" />
          {canSeeOtherDeptButtons
            ? `สถานะสติกเกอร์รับรองความปลอดภัยประจำแผนก (${departments.length} แผนก)`
            : `สถานะสติกเกอร์รับรองความปลอดภัยแผนก ${user.department}`}
        </h2>

        <div className={`grid gap-2.5 text-xs ${
          visibleDepartments.length <= 1
            ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
            : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7'
        }`}>
          {visibleDepartments.map(deptObj => {
            const dept = deptObj.code
            const deptUnits = units.filter(u => u.department === dept)
            const isMyDept = user.department === dept
            const hasMultiUnits = deptUnits.length > 1
            const singleUnit = deptUnits[0] || null

            let cardStage = 'inspecting'
            if (deptUnits.length > 0) {
              const activeUnits = deptUnits.filter(u => u.totalEquipment > 0)
              if (activeUnits.length === 0) cardStage = 'no_equipment'
              else if (activeUnits.every(u => u.workflowStage === 'affixed')) cardStage = 'affixed'
              else if (activeUnits.some(u => u.workflowStage === 'pending')) cardStage = 'pending'
              else if (activeUnits.some(u => u.workflowStage === 'approved')) cardStage = 'approved'
              else if (activeUnits.some(u => u.workflowStage === 'partial_affixed' || u.workflowStage === 'affixed')) cardStage = 'partial_affixed'
              else if (activeUnits.every(u => u.allPassed100)) cardStage = 'ready_for_rep'
              else if (activeUnits.some(u => u.failed > 0)) cardStage = 'has_defects'
              else cardStage = 'inspecting'
            }
            const stageInfo = WORKFLOW_BADGE_MAP[cardStage] || WORKFLOW_BADGE_MAP.inspecting

            return (
              <div
                key={dept}
                onClick={() => canSeeOtherDeptButtons && setDeptFilter(deptFilter === dept ? '' : dept)}
                className={`p-3 rounded-2xl border text-center transition-all flex flex-col justify-between gap-1.5 ${
                  canSeeOtherDeptButtons ? 'cursor-pointer' : ''
                } ${
                  deptFilter === dept
                    ? 'ring-2 ring-blue-500 bg-blue-50/50 border-blue-400'
                    : isMyDept
                    ? 'border-blue-300 bg-blue-50/30'
                    : 'border-gray-200 hover:border-gray-300 bg-gray-50/50'
                }`}
              >
                <div>
                  <div className="font-extrabold text-sm text-gray-900">{dept}</div>
                  <div className="text-[10px] text-gray-500 truncate mb-1.5">
                    {getDeptShortName(dept, deptObj.shortName)}
                  </div>
                </div>

                {hasMultiUnits ? (
                  <div className="flex flex-wrap items-center justify-center gap-1">
                    {deptUnits.map(u => {
                      const uBadge = WORKFLOW_BADGE_MAP[u.workflowStage] || WORKFLOW_BADGE_MAP.inspecting
                      return (
                        <span
                          key={u.key}
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${uBadge.cls}`}
                          title={`${u.label}: ${uBadge.label}`}
                        >
                          {u.label} {u.record ? `${u.record.quantityRequested}` : `${u.passed}/${u.totalEquipment}`}
                        </span>
                      )
                    })}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${stageInfo.cls}`}>
                      {singleUnit
                        ? (singleUnit.workflowStage === 'partial_affixed'
                            ? `ติดแล้ว ${singleUnit.record?.quantityApproved || singleUnit.record?.quantityRequested || 0}/${singleUnit.totalEquipment} (ยังไม่ครบ)`
                            : singleUnit.record
                              ? (getStickerStatusLabel(singleUnit.workflowStage) || stageInfo.label)
                              : singleUnit.allPassed100
                                ? 'ครบ 100% · รอขอเบิก'
                                : `${singleUnit.passed}/${singleUnit.totalEquipment} เครื่อง`)
                        : stageInfo.label}
                    </span>
                    {singleUnit?.record && (
                      <div className="text-[11px] font-bold text-blue-700">
                        {singleUnit.record.quantityApproved > 0
                          ? `อนุมัติ ${singleUnit.record.quantityApproved} ดวง`
                          : `ขอเบิก ${singleUnit.record.quantityRequested} ดวง`}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Workflow Explanation Banner */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 p-4 rounded-2xl">
        <div className="text-xs font-bold text-blue-900 mb-2">
          ขั้นตอนการตรวจสอบและเบิกสติกเกอร์ (ส่งผ่านตัวแทนแผนกก่อนถึง จป./Admin):
        </div>
        <div className="flex items-center gap-1.5 text-xs text-blue-800 flex-wrap">
          <span className="bg-white px-2.5 py-1 rounded-lg border border-blue-200 font-semibold shadow-2xs">
            1. ผู้ตรวจตรวจครบ 100% ทุกเครื่อง
          </span>
          <span className="text-blue-400">→</span>
          <span className="bg-white px-2.5 py-1 rounded-lg border border-blue-200 font-semibold shadow-2xs">
            2. ตัวแทนแผนกตรวจสอบ & กด "ขอเบิก"
          </span>
          <span className="text-blue-400">→</span>
          <span className="bg-white px-2.5 py-1 rounded-lg border border-blue-200 font-semibold shadow-2xs">
            3. จป. (SHE) / Admin อนุมัติ
          </span>
          <span className="text-blue-400">→</span>
          <span className="bg-white px-2.5 py-1 rounded-lg border border-blue-200 font-semibold shadow-2xs">
            4. นำสติกเกอร์ไปติดที่เครื่องจริง
          </span>
          <span className="text-blue-400">→</span>
          <span className="bg-green-100 text-green-800 px-2.5 py-1 rounded-lg border border-green-300 font-bold shadow-2xs">
            5. ตัวแทนแผนก / ผู้ตรวจ กดยืนยันติดแล้ว (เสร็จสมบูรณ์)
          </span>
        </div>
      </div>

      {/* Unit Readiness & Records List */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-2" />
          <p className="text-gray-400 text-xs">กำลังโหลดสถานะการตรวจและสติกเกอร์...</p>
        </div>
      ) : units.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-gray-200 shadow-sm space-y-3">
          <Tag className="w-12 h-12 text-gray-300 mx-auto" />
          <h3 className="font-bold text-gray-800 text-base">ไม่พบรายการแผนกหรือเครื่องใช้ไฟฟ้า</h3>
        </div>
      ) : (
        <div className="space-y-4">
          {units.map(unit => {
            const record = unit.record
            const stage = unit.workflowStage
            const stageMeta = WORKFLOW_BADGE_MAP[stage] || WORKFLOW_BADGE_MAP.inspecting
            const isExpanded = Boolean(expandedUnits[unit.key])
            const canActForDept = !user.department || user.department === unit.department || canCrossDeptInspect
            const canRepRequest = isRepresentative && canActForDept && stage === 'ready_for_rep'
            const canConfirmAffix =
              (isAdminOrShe || ((isRepresentative || isInspector) && canActForDept)) &&
              stage === 'approved'
            const draft = getApprovalDraft(unit)
            const cleanPassQty = unit.passedNoDefectCount ?? unit.passed ?? 0
            const requestedQty = record?.quantityRequested || unit.totalEquipment || 0
            const selectedApproveQty =
              draft.mode === 'passed_no_defect'
                ? cleanPassQty
                : draft.mode === 'custom'
                  ? (parseInt(draft.customQty, 10) || 0)
                  : requestedQty
            const unitHeading = unit.subUnit
              ? formatStickerUnitDisplay(unit.department, unit.subUnit)
              : unit.department

            return (
              <div
                key={unit.key}
                className={`bg-white p-5 sm:p-6 rounded-3xl border shadow-sm space-y-4 transition-shadow hover:shadow-md ${
                  stage === 'ready_for_rep'
                    ? 'border-indigo-300 ring-1 ring-indigo-100'
                    : stage === 'pending'
                      ? 'border-amber-200'
                      : 'border-gray-200/80'
                }`}
              >
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
                  <div className="flex items-center gap-3">
                    <span className="font-extrabold text-base sm:text-lg text-blue-900 bg-blue-50 px-3 py-1 rounded-xl border border-blue-200 whitespace-nowrap">
                      {unitHeading}
                    </span>
                    <div>
                      <h3 className="font-bold text-gray-900 text-sm sm:text-base">
                        {unit.subUnit ? unit.fullLabel : getDeptName(unit.department)}
                      </h3>
                      <p className="text-xs text-gray-500">
                        ประจำเดือน {formatMonth(month)} · ผ่านเกณฑ์{' '}
                        <span className="font-bold text-slate-800">{unit.passed}/{unit.totalEquipment}</span> เครื่อง
                        {unit.suspendedCount > 0 && ` (งดใช้งาน ${unit.suspendedCount} เครื่อง)`}
                      </p>
                    </div>
                  </div>

                  <span className={`inline-block self-start sm:self-auto text-xs font-bold px-3 py-1 rounded-full border ${stageMeta.cls}`}>
                    {stage === 'partial_affixed' && record
                      ? `ติดแล้ว ${record.quantityApproved || record.quantityRequested || 0}/${unit.totalEquipment} ดวง (ยังไม่ครบ)`
                      : stageMeta.label}
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700">
                      ความคืบหน้าการตรวจผ่านเพื่อขอเบิกสติกเกอร์: {unit.passed}/{unit.totalEquipment} เครื่อง
                    </span>
                    <span className={`font-extrabold ${unit.allPassed100 ? 'text-emerald-600' : 'text-blue-600'}`}>
                      {unit.totalEquipment > 0 ? Math.round((unit.passed / unit.totalEquipment) * 100) : 0}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        unit.allPassed100 ? 'bg-emerald-500' : unit.failed > 0 ? 'bg-amber-500' : 'bg-blue-600'
                      }`}
                      style={{
                        width: `${unit.totalEquipment > 0 ? Math.min(100, Math.round((unit.passed / unit.totalEquipment) * 100)) : 0}%`
                      }}
                    />
                  </div>
                </div>

                {/* Submitted Sticker Record Info (only visible after Representative submits) */}
                {record && (
                  <div className="space-y-2 bg-gray-50 p-4 rounded-2xl">
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs sm:text-sm">
                      <div>
                        <div className="text-gray-400 text-xs">จำนวนที่ขอเบิก:</div>
                        <div className="font-extrabold text-xl text-blue-600 mt-0.5">
                          {record.quantityRequested} <span className="text-xs font-normal text-gray-500">ดวง</span>
                        </div>
                      </div>

                      <div>
                        <div className="text-gray-400 text-xs">จำนวนที่อนุมัติ:</div>
                        <div className={`font-extrabold text-xl mt-0.5 ${record.quantityApproved > 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
                          {record.quantityApproved > 0 ? record.quantityApproved : '-'}
                          {record.quantityApproved > 0 && (
                            <span className="text-xs font-normal text-gray-500 ml-1">ดวง</span>
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="text-gray-400 text-xs">ผู้ตรวจสอบและขอเบิก (ตัวแทนแผนก):</div>
                        <div className="font-semibold text-gray-800 mt-0.5">{record.requestedByName || '-'}</div>
                        <div className="text-[11px] text-gray-400">{formatDate(record.requestedAt || record.createdAt)}</div>
                      </div>

                      <div>
                        <div className="text-gray-400 text-xs">ผู้อนุมัติ (จป. SHE / Admin):</div>
                        <div className="font-semibold text-gray-800 mt-0.5">{record.approvedByName || '-'}</div>
                        {record.approvedAt && (
                          <div className="text-[11px] text-gray-400">{formatDate(record.approvedAt)}</div>
                        )}
                      </div>

                      <div>
                        <div className="text-gray-400 text-xs">ยืนยันติดสติกเกอร์ที่เครื่อง:</div>
                        <div className="font-semibold text-gray-800 mt-0.5">{record.affixedConfirmedBy || '-'}</div>
                        {record.affixedAt && (
                          <div className="text-[11px] text-gray-400">{formatDate(record.affixedAt)}</div>
                        )}
                      </div>
                    </div>
                    {record.notes && (
                      <div className="text-[11px] font-medium text-slate-600 pt-2 border-t border-gray-200/70">
                        รายละเอียดการอนุมัติ: {record.notes}
                      </div>
                    )}
                  </div>
                )}

                {/* Admin / SHE 3-mode approval options */}
                {isAdminOrShe && stage === 'pending' && record && (
                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-3">
                    <div className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                      <CheckCircle className="w-4 h-4 text-emerald-600" />
                      เลือกรูปแบบการอนุมัติการเบิกสติกเกอร์ (Admin / จป.)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => updateApprovalDraft(unit.key, { mode: 'all' }, requestedQty)}
                        className={`p-2.5 rounded-xl border text-left transition-all ${
                          draft.mode === 'all'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-white text-slate-700 border-emerald-200 hover:border-emerald-400'
                        }`}
                      >
                        <div className="font-bold">อนุมัติจำนวนทั้งหมด</div>
                        <div className={`text-[11px] mt-0.5 ${draft.mode === 'all' ? 'text-emerald-100' : 'text-slate-500'}`}>
                          อนุมัติ {requestedQty} ดวง (ครบทั้งรายการ)
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => updateApprovalDraft(unit.key, { mode: 'passed_no_defect' }, requestedQty)}
                        className={`p-2.5 rounded-xl border text-left transition-all ${
                          draft.mode === 'passed_no_defect'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-white text-slate-700 border-emerald-200 hover:border-emerald-400'
                        }`}
                      >
                        <div className="font-bold">เฉพาะตัวที่ผ่าน / ไม่มีข้อบกพร่อง</div>
                        <div className={`text-[11px] mt-0.5 ${draft.mode === 'passed_no_defect' ? 'text-emerald-100' : 'text-slate-500'}`}>
                          {cleanPassQty} เครื่อง (ผ่านโดยไม่พบข้อบกพร่อง)
                        </div>
                      </button>

                      <div
                        onClick={() => updateApprovalDraft(unit.key, { mode: 'custom' }, requestedQty)}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          draft.mode === 'custom'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-white text-slate-700 border-emerald-200 hover:border-emerald-400'
                        }`}
                      >
                        <div className="font-bold">ระบุจำนวนสติกเกอร์เอง</div>
                        <div className="mt-1.5 flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                          <input
                            type="number"
                            min={1}
                            max={9999}
                            value={draft.customQty}
                            onFocus={() => updateApprovalDraft(unit.key, { mode: 'custom' }, requestedQty)}
                            onChange={e => updateApprovalDraft(unit.key, { mode: 'custom', customQty: e.target.value }, requestedQty)}
                            className="w-24 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-400"
                          />
                          <span className={`text-[11px] font-semibold ${draft.mode === 'custom' ? 'text-white' : 'text-slate-500'}`}>
                            ดวง
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Machine Review Table Toggle */}
                {unit.machines && unit.machines.length > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleExpandUnit(unit.key)}
                      className="text-xs font-bold text-blue-700 hover:text-blue-900 bg-blue-50/70 hover:bg-blue-100/70 px-3 py-1.5 rounded-xl border border-blue-200/70 inline-flex items-center gap-1.5 transition-colors"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      <span>
                        {isExpanded ? 'ซ่อนรายการตรวจสอบ' : `ตรวจสอบความเรียบร้อยรายเครื่อง (${unit.machines.length} เครื่อง)`}
                      </span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>

                    {isExpanded && (
                      <div className="mt-3 rounded-2xl border border-slate-200 overflow-hidden bg-slate-50/60">
                        <div className="max-h-72 overflow-y-auto divide-y divide-slate-200/70">
                          {unit.machines.map(m => (
                            <div
                              key={m.equipmentId}
                              className="px-3.5 py-2.5 bg-white flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md">
                                  {m.assetId}
                                </span>
                                <span className="font-semibold text-slate-800 truncate">{m.name}</span>
                                {m.location && (
                                  <span className="text-[11px] text-slate-400 truncate hidden sm:inline">
                                    · {m.location}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 ml-auto">
                                {m.inspectorName && (
                                  <span className="text-[11px] text-slate-500">
                                    โดย {m.inspectorName}
                                  </span>
                                )}
                                {m.photoCount > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                                    <Image className="w-3 h-3" /> {m.photoCount}
                                  </span>
                                )}
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  m.monthlyResult === 'pass'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : m.monthlyResult === 'fail'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}>
                                  {m.monthlyResult === 'pass' ? '✓ ผ่าน' : m.monthlyResult === 'fail' ? '✗ ไม่ผ่าน' : 'รอตรวจ'}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Action Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-xs text-slate-500">
                    {stage === 'ready_for_rep' && isInspector && (
                      <span className="inline-flex items-center gap-1.5 text-indigo-700 font-semibold">
                        <Clock className="w-4 h-4" />
                        ตรวจผ่านครบทั้ง {unit.totalEquipment} เครื่องแล้ว — รอ "ตัวแทนแผนก" ตรวจสอบและส่งขอเบิกไป จป./Admin
                      </span>
                    )}
                    {stage === 'ready_for_rep' && isAdminOrShe && (
                      <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
                        <Clock className="w-4 h-4 text-indigo-600" />
                        ตรวจผ่านครบ 100% — รอตัวแทนแผนกตรวจสอบและส่งคำขอเบิกเข้ามาก่อนอนุมัติ
                      </span>
                    )}
                    {(stage === 'inspecting' || stage === 'has_defects') && (
                      <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
                        <AlertTriangle className="w-4 h-4" />
                        ต้องตรวจผ่านครบทั้ง {unit.totalEquipment} เครื่องก่อน จึงจะส่งขอเบิกสติกเกอร์ได้
                        {unit.pending > 0 ? ` (รอตรวจ ${unit.pending})` : ''}
                        {unit.failed > 0 ? ` (ไม่ผ่าน ${unit.failed})` : ''}
                      </span>
                    )}
                    {stage === 'approved' && (isRepresentative || isInspector) && (
                      <span className="inline-flex items-center gap-1.5 text-blue-700 font-semibold">
                        <Stamp className="w-4 h-4" />
                        จป./Admin อนุมัติแล้ว {record?.quantityApproved || record?.quantityRequested || 0} ดวง — ตัวแทนแผนกหรือผู้ตรวจสามารถกดยืนยันการติดสติกเกอร์ได้
                      </span>
                    )}
                    {stage === 'partial_affixed' && (
                      <span className="inline-flex items-center gap-1.5 text-teal-800 font-medium">
                        <AlertTriangle className="w-4 h-4 text-teal-600" />
                        ติดสติกเกอร์แล้วบางส่วน ({record?.quantityApproved || record?.quantityRequested || 0}/{unit.totalEquipment} ดวง) — ยังตรวจ/ติดไม่ครบทั้ง {unit.totalEquipment} เครื่อง
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 ml-auto">
                    {(stage === 'inspecting' || stage === 'has_defects' || (stage === 'partial_affixed' && !unit.allPassed100)) && (
                      <button
                        type="button"
                        onClick={() => navigate('/inspection')}
                        className="btn-secondary text-xs py-2 px-3.5 rounded-xl flex items-center gap-1.5"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        ไปหน้าตรวจเช็ค
                      </button>
                    )}

                    {canRepRequest && (
                      <button
                        type="button"
                        onClick={() => handleRequest(unit)}
                        disabled={requestingKey === unit.key}
                        className="btn-primary flex items-center gap-1.5 text-xs sm:text-sm py-2 px-4 rounded-xl shadow-md shadow-blue-500/20"
                      >
                        <Tag className="w-4 h-4" />
                        {requestingKey === unit.key
                          ? 'กำลังส่งคำขอ...'
                          : unit.unissuedCount > 0 && unit.unissuedCount < unit.totalEquipment
                            ? `ตรวจสอบครบแล้ว · ขอเบิกส่วนที่เหลือ (${unit.unissuedCount} ดวง)`
                            : `ตรวจสอบครบแล้ว · ขอเบิกสติกเกอร์ (${unit.totalEquipment} ดวง)`}
                      </button>
                    )}

                    {isAdminOrShe && stage === 'pending' && record && (
                      <button
                        type="button"
                        disabled={approvingId === (record._id || record.id)}
                        onClick={() => handleApprove(unit)}
                        className="btn-success flex items-center gap-1.5 text-xs sm:text-sm py-2 px-4 rounded-xl disabled:opacity-60"
                      >
                        <CheckCircle className="w-4 h-4" />
                        {approvingId === (record._id || record.id)
                          ? 'กำลังอนุมัติ...'
                          : `ยืนยันอนุมัติ (${selectedApproveQty} ดวง)`}
                      </button>
                    )}

                    {canConfirmAffix && record && (
                      <button
                        type="button"
                        onClick={() => handleAffixed(record._id || record.id, unitHeading)}
                        className="btn-primary flex items-center gap-1.5 text-xs sm:text-sm py-2 px-4 rounded-xl shadow-md shadow-blue-500/20"
                      >
                        <Stamp className="w-4 h-4" />
                        ยืนยันนำไปติดที่เครื่องจริงแล้ว
                      </button>
                    )}

                    {isAdminOrShe && record && (stage === 'partial_affixed' || stage === 'pending' || stage === 'approved') && (
                      <button
                        type="button"
                        onClick={() => handleResetSticker(record._id || record.id, unitHeading)}
                        className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 text-slate-600 text-xs font-bold inline-flex items-center gap-1 transition-colors"
                        title="ล้างสถานะคำขอสติกเกอร์นี้เพื่อเริ่มใหม่"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>ล้างสถานะสติกเกอร์</span>
                      </button>
                    )}

                    {stage === 'affixed' && (
                      <div className="text-xs sm:text-sm font-bold text-green-700 bg-green-50 px-3 py-1.5 rounded-xl border border-green-200 flex items-center gap-1.5">
                        <CheckCircle className="w-4 h-4 text-green-600" />
                        ติดสติกเกอร์ครบถ้วน พร้อมรับการ Audit
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

import { useState, useEffect } from 'react'
import api from '../../utils/api'
import { useAuth } from '../../contexts/AuthContext'
import { useDepartments } from '../../contexts/DepartmentContext'
import { canUserCrossDepartmentInspect } from '../../utils/permissions'
import { STICKER_STATUS_LABELS, getCurrentMonth, formatMonth, formatDate } from '../../utils/constants'
import toast from 'react-hot-toast'
import { Tag, CheckCircle, Stamp, Building } from 'lucide-react'

export default function StickerPage() {
  const { user } = useAuth()
  const { departments, getDeptName, getDeptShortName } = useDepartments()
  const canCrossDeptInspect = canUserCrossDepartmentInspect(user)
  const canSeeOtherDeptButtons = user.role === 'admin' || canCrossDeptInspect || !user?.department
  const visibleDepartments = canSeeOtherDeptButtons
    ? departments
    : departments.filter(d => d.code === user.department)
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [month, setMonth] = useState(getCurrentMonth())
  const [deptFilter, setDeptFilter] = useState('')
  const [requesting, setRequesting] = useState(false)

  const isAdminOrShe = user.role === 'admin' || user.role === 'she'

  const load = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ month })
      if (deptFilter) params.set('department', deptFilter)
      const res = await api.get(`/stickers?${params}`)
      setRecords(res.data.data || [])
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

  const handleRequest = async (targetDept) => {
    const deptToRequest = targetDept || user.department
    if (!deptToRequest) {
      toast.error('กรุณาระบุแผนกที่ต้องการขอเบิก')
      return
    }

    setRequesting(true)
    try {
      await api.post('/stickers/request', { month, department: deptToRequest })
      toast.success(`ส่งคำขอเบิกสติกเกอร์แผนก ${deptToRequest} สำเร็จ`)
      load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาดในการขอเบิก')
    } finally {
      setRequesting(false)
    }
  }

  const handleApprove = async (id, dept) => {
    try {
      await api.patch(`/stickers/${id}/approve`)
      toast.success(`จป. (SHE) อนุมัติสติกเกอร์แผนก ${dept} สำเร็จ`)
      load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาด')
    }
  }

  const handleAffixed = async (id, dept) => {
    if (!confirm(`ยืนยันว่าตัวแทนได้นำสติกเกอร์ไปติดที่เครื่องใช้ไฟฟ้าแผนก ${dept} ครบทุกเครื่องแล้ว?`)) return
    try {
      await api.patch(`/stickers/${id}/affixed`)
      toast.success(`ยืนยันการติดสติกเกอร์แผนก ${dept} เรียบร้อย 100%`)
      load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาด')
    }
  }

  const statusColor = {
    not_requested: 'bg-gray-100 text-gray-700 border-gray-200',
    pending: 'bg-amber-100 text-amber-800 border-amber-200',
    approved: 'bg-blue-100 text-blue-800 border-blue-200',
    rejected: 'bg-red-100 text-red-800 border-red-200',
    affixed: 'bg-green-100 text-green-800 border-green-200',
  }

  const myDeptRecord = user.department ? records.find(r => r.department === user.department) : null
  const canUserRequest = user.role === 'representative' && Boolean(user.department) && !myDeptRecord

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-gray-200/80 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900">
              การเบิก-ติดสติกเกอร์ความปลอดภัย (Safety Stickers)
            </h1>
            <span className="bg-blue-100 text-blue-800 text-xs font-bold px-2.5 py-0.5 rounded-full">
              {canSeeOtherDeptButtons ? `ครบทั้ง ${departments.length} แผนก` : `แผนก ${user.department}`}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            ควบคุมสิทธิ์การเบิกสติกเกอร์ประจำเดือน {formatMonth(month)} เฉพาะเครื่องที่ผ่านการตรวจ 100%
          </p>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="month"
            value={month}
            onChange={e => setMonth(e.target.value)}
            className="input w-auto text-xs sm:text-sm py-2 font-semibold bg-gray-50"
          />

          {canUserRequest && (
            <button
              onClick={() => handleRequest(user.department)}
              disabled={requesting}
              className="btn-primary flex items-center gap-2 text-xs sm:text-sm py-2 px-4 rounded-xl shadow-md shadow-blue-500/20"
            >
              <Tag className="w-4 h-4" />
              {requesting ? 'กำลังส่งคำขอ...' : `ขอเบิกสติกเกอร์แผนก ${user.department}`}
            </button>
          )}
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
            const rec = records.find(r => r.department === dept)
            const st = rec?.status || 'not_requested'
            const isMyDept = user.department === dept

            return (
              <div
                key={dept}
                onClick={() => canSeeOtherDeptButtons && setDeptFilter(deptFilter === dept ? '' : dept)}
                className={`p-3 rounded-2xl border text-center transition-all ${
                  canSeeOtherDeptButtons ? 'cursor-pointer' : ''
                } ${
                  deptFilter === dept
                    ? 'ring-2 ring-blue-500 bg-blue-50/50 border-blue-400'
                    : isMyDept
                    ? 'border-blue-300 bg-blue-50/30'
                    : 'border-gray-200 hover:border-gray-300 bg-gray-50/50'
                }`}
              >
                <div className="font-extrabold text-sm text-gray-900">{dept}</div>
                <div className="text-[10px] text-gray-500 truncate mb-1">{getDeptShortName(dept, deptObj.shortName)}</div>
                <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusColor[st]}`}>
                  {STICKER_STATUS_LABELS[st]}
                </span>
                {rec && (
                  <div className="text-[11px] font-bold text-blue-700 mt-1">
                    {rec.quantityRequested} ดวง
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
          ขั้นตอนการเบิก-ติดสติกเกอร์ประจำเดือน (5 ขั้นตอนแบบปิดลูป):
        </div>
        <div className="flex items-center gap-1.5 text-xs text-blue-800 flex-wrap">
          <span className="bg-white px-2.5 py-1 rounded-lg border border-blue-200 font-semibold shadow-2xs">
            1. ตรวจเช็คเครื่องมือตามเช็กลิสต์
          </span>
          <span className="text-blue-400">→</span>
          <span className="bg-white px-2.5 py-1 rounded-lg border border-blue-200 font-semibold shadow-2xs">
            2. ตัวแทนแผนกกด "ขอเบิก"
          </span>
          <span className="text-blue-400">→</span>
          <span className="bg-white px-2.5 py-1 rounded-lg border border-blue-200 font-semibold shadow-2xs">
            3. จป. (SHE) ตรวจรูป & อนุมัติ
          </span>
          <span className="text-blue-400">→</span>
          <span className="bg-white px-2.5 py-1 rounded-lg border border-blue-200 font-semibold shadow-2xs">
            4. นำสติกเกอร์ไปติดที่เครื่องจริง
          </span>
          <span className="text-blue-400">→</span>
          <span className="bg-green-100 text-green-800 px-2.5 py-1 rounded-lg border border-green-300 font-bold shadow-2xs">
            5. กดยืนยันติดแล้ว (เสร็จสมบูรณ์)
          </span>
        </div>
      </div>

      {/* Records List */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-2" />
          <p className="text-gray-400 text-xs">กำลังโหลดข้อมูลสติกเกอร์...</p>
        </div>
      ) : records.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-gray-200 shadow-sm space-y-3">
          <Tag className="w-12 h-12 text-gray-300 mx-auto" />
          <h3 className="font-bold text-gray-800 text-base">ยังไม่มีการขอเบิกสติกเกอร์ในเดือนนี้</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            เมื่อตัวแทนแผนกตรวจเช็คเครื่องมือและผ่านเกณฑ์ สามารถกดปุ่มขอเบิกสติกเกอร์ได้ทันที
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {records.map(record => {
            const isMyDept = user.role === 'representative' && Boolean(user.department) && user.department === record.department
            const canAffix = (isMyDept || isAdminOrShe) && record.status === 'approved'

            return (
              <div
                key={record._id || record.id}
                className="bg-white p-5 sm:p-6 rounded-3xl border border-gray-200/80 shadow-sm space-y-4 hover:shadow-md transition-shadow"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
                  <div className="flex items-center gap-3">
                    <span className="font-extrabold text-lg sm:text-xl text-blue-900 bg-blue-50 px-3 py-1 rounded-xl border border-blue-200">
                      {record.department}
                    </span>
                    <div>
                      <h3 className="font-bold text-gray-900 text-sm sm:text-base">
                        {getDeptName(record.department)}
                      </h3>
                      <p className="text-xs text-gray-400">ประจำเดือน {formatMonth(record.month)}</p>
                    </div>
                  </div>

                  <span className={`inline-block self-start sm:self-auto text-xs font-bold px-3 py-1 rounded-full border ${statusColor[record.status]}`}>
                    {STICKER_STATUS_LABELS[record.status]}
                  </span>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs sm:text-sm bg-gray-50 p-4 rounded-2xl">
                  <div>
                    <div className="text-gray-400 text-xs">จำนวนที่ขอเบิก:</div>
                    <div className="font-extrabold text-xl text-blue-600 mt-0.5">
                      {record.quantityRequested} <span className="text-xs font-normal text-gray-500">ดวง</span>
                    </div>
                  </div>

                  <div>
                    <div className="text-gray-400 text-xs">ผู้ขอเบิก (ตัวแทนแผนก):</div>
                    <div className="font-semibold text-gray-800 mt-0.5">{record.requestedByName || '-'}</div>
                    <div className="text-[11px] text-gray-400">{formatDate(record.requestedAt || record.createdAt)}</div>
                  </div>

                  <div>
                    <div className="text-gray-400 text-xs">ผู้อนุมัติ (จป. SHE):</div>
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

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-2 pt-1">
                  {isAdminOrShe && record.status === 'pending' && (
                    <button
                      onClick={() => handleApprove(record._id || record.id, record.department)}
                      className="btn-success flex items-center gap-1.5 text-xs sm:text-sm py-2 px-4 rounded-xl"
                    >
                      <CheckCircle className="w-4 h-4" />
                      อนุมัติการเบิก ({record.quantityRequested} ดวง)
                    </button>
                  )}

                  {canAffix && (
                    <button
                      onClick={() => handleAffixed(record._id || record.id, record.department)}
                      className="btn-primary flex items-center gap-1.5 text-xs sm:text-sm py-2 px-4 rounded-xl shadow-md shadow-blue-500/20"
                    >
                      <Stamp className="w-4 h-4" />
                      ยืนยันนำไปติดที่เครื่องจริงแล้ว
                    </button>
                  )}

                  {record.status === 'affixed' && (
                    <div className="text-xs sm:text-sm font-bold text-green-700 bg-green-50 px-3 py-1.5 rounded-xl border border-green-200 flex items-center gap-1.5">
                      <CheckCircle className="w-4 h-4 text-green-600" />
                      ติดสติกเกอร์ครบถ้วน พร้อมรับการ Audit
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import api, { resolveAssetUrl } from '../../utils/api'
import { useAuth } from '../../contexts/AuthContext'
import { DEPARTMENTS, DEPT_NAMES, formatDate, getCurrentMonth } from '../../utils/constants'
import {
  Search, Eye, Image, Plus, CheckCircle, AlertTriangle,
  User, Building, MapPin, Zap, Tag, Cloud, Filter
} from 'lucide-react'

function InspectionDetailModal({ item, onClose }) {
  if (!item) return null

  const assetId = item.equipmentAssetId || item.equipment?.assetId || '-'
  const equipName = item.equipmentName || item.equipment?.name || '-'
  const equipType = item.equipmentCategory || item.equipment?.type || '-'
  const area = item.responsibleArea || item.equipment?.location || '-'
  const inspector = item.inspectorName || item.inspector?.name || '-'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="p-5 sm:p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 rounded-t-3xl">
          <div>
            <h2 className="text-lg font-bold text-gray-900">รายละเอียดผลการตรวจเช็ค</h2>
            <p className="text-xs text-gray-500">รหัสอุปกรณ์: {assetId} · วันที่ {formatDate(item.submittedAt)}</p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-700 text-2xl font-bold w-8 h-8 rounded-full hover:bg-gray-200/50 flex items-center justify-center transition-colors"
          >
            &times;
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* 5 KEY VARIABLES BADGES */}
          <div className="bg-blue-50/70 p-4 rounded-2xl border border-blue-100 text-xs sm:text-sm">
            <div className="font-bold text-blue-900 mb-2.5 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-blue-600" /> ข้อมูลตัวแปรหลัก
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><span className="text-gray-500">1. ผู้ตรวจ:</span> <span className="font-semibold text-gray-800">{inspector}</span></div>
              <div><span className="text-gray-500">2. แผนก:</span> <span className="font-semibold text-gray-800">{item.department} ({DEPT_NAMES[item.department]})</span></div>
              <div><span className="text-gray-500">3. พื้นที่รับผิดชอบ:</span> <span className="font-semibold text-gray-800">{area}</span></div>
              <div><span className="text-gray-500">4. ประเภทอุปกรณ์:</span> <span className="font-semibold text-gray-800">{equipType}</span></div>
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
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-bold text-gray-800 text-sm flex items-center gap-1.5">
                <Image className="w-4 h-4 text-blue-600" /> รูปภาพหลักฐาน
              </h3>
            </div>

            {/* After Photos (Primary) */}
            {item.photosAfter?.length > 0 ? (
              <div className="space-y-1.5 mb-3">
                <div className="text-xs font-semibold text-gray-700">📷 ภาพหลังการตรวจ:</div>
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
              <div className="text-xs text-gray-400 italic mb-2">ไม่มีภาพถ่ายแนบ</div>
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
        </div>
      </div>
    </div>
  )
}

export default function InspectionListPage() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [items, setItems] = useState([])
  const [equipmentList, setEquipmentList] = useState([])
  const [loading, setLoading] = useState(true)
  const [month, setMonth] = useState(getCurrentMonth())
  const [deptFilter, setDeptFilter] = useState('')
  const [resultFilter, setResultFilter] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const [showEquipPicker, setShowEquipPicker] = useState(false)
  const [equipSearch, setEquipSearch] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ month })
      if (deptFilter) params.set('department', deptFilter)
      if (resultFilter) params.set('result', resultFilter)
      const res = await api.get(`/inspections?${params}`)
      setItems(res.data.data || [])
    } finally {
      setLoading(false)
    }
  }

  const loadEquipment = async () => {
    try {
      const res = await api.get('/equipment')
      setEquipmentList(res.data.data || [])
    } catch {}
  }

  useEffect(() => {
    load()
    loadEquipment()
  }, [month, deptFilter, resultFilter])

  const filtered = items.filter(i => {
    const asset = i.equipmentAssetId || i.equipment?.assetId || ''
    const currentAsset = i.equipment?.assetId || ''
    const currentDept = i.equipment?.department || ''
    const name = i.equipmentName || i.equipment?.name || ''
    const inspector = i.inspectorName || ''
    const area = i.responsibleArea || ''
    const type = i.equipmentCategory || i.equipment?.type || ''
    const text = `${asset} ${currentAsset} ${i.department || ''} ${currentDept} ${name} ${inspector} ${area} ${type}`.toLowerCase()
    return text.includes(search.toLowerCase())
  })

  // Equipment available for inspection (filtered by user department if representative)
  const selectableEquip = equipmentList.filter(eq => {
    if (user?.role === 'representative' && user.department && eq.department !== user.department) {
      return false
    }
    const q = equipSearch.trim().toLowerCase()
    if (!q) return true
    return [
      eq.assetId,
      eq.name,
      eq.type,
      eq.location,
      eq.responsibleArea,
      eq.serialNumber,
      eq.responsiblePerson,
      eq.responsiblePosition
    ].some(v => v?.toLowerCase().includes(q))
  })

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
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
      <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-sm flex flex-wrap gap-2.5 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            className="input pl-9 text-xs sm:text-sm py-2"
            placeholder="ค้นหาตามรหัสเครื่อง, ชื่อ, ผู้ตรวจ, พื้นที่..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <input
          type="month"
          value={month}
          onChange={e => setMonth(e.target.value)}
          className="input w-auto text-xs sm:text-sm py-2"
        />

        {user?.role !== 'representative' && (
          <select
            className="input w-auto text-xs sm:text-sm py-2"
            value={deptFilter}
            onChange={e => setDeptFilter(e.target.value)}
          >
            <option value="">ทุกแผนก (7 แผนก)</option>
            {DEPARTMENTS.map(d => (
              <option key={d} value={d}>{d} — {DEPT_NAMES[d]}</option>
            ))}
          </select>
        )}

        <select
          className="input w-auto text-xs sm:text-sm py-2"
          value={resultFilter}
          onChange={e => setResultFilter(e.target.value)}
        >
          <option value="">ผลตรวจทั้งหมด</option>
          <option value="pass">ผ่าน (Pass)</option>
          <option value="fail">ไม่ผ่าน (Fail)</option>
        </select>
      </div>

      {/* Main Content: Desktop Table & Mobile Cards */}
      {loading ? (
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
                    <div><span className="text-gray-400">แผนก:</span> <span className="font-medium text-gray-800">{item.department}</span></div>
                    <div><span className="text-gray-400">พื้นที่:</span> <span className="font-medium text-gray-800">{area}</span></div>
                    <div><span className="text-gray-400">ผู้ตรวจ:</span> <span className="font-medium text-gray-800">{inspector}</span></div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-gray-400 pt-1">
                    <span>{formatDate(item.submittedAt)}</span>
                    <span className="text-blue-600 font-semibold flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5" /> ดูผลตรวจ
                    </span>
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
                    <th className="px-4 py-3.5 text-right">รายละเอียด</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map(item => {
                    const assetId = item.equipmentAssetId || item.equipment?.assetId || '-'
                    const name = item.equipmentName || item.equipment?.name || '-'
                    const type = item.equipmentCategory || item.equipment?.type || '-'
                    const area = item.responsibleArea || item.equipment?.location || '-'
                    const inspector = item.inspectorName || '-'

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
                        </td>
                        <td className="px-4 py-3.5 text-xs text-gray-700 font-medium">{type}</td>
                        <td className="px-4 py-3.5">
                          <span className="px-2 py-0.5 bg-blue-50 text-blue-700 font-semibold text-xs rounded-md border border-blue-200">
                            {item.department}
                          </span>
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
                          <span className="inline-flex items-center gap-1 text-[11px] text-gray-700 bg-gray-100 px-2 py-0.5 rounded-full border border-gray-200">
                            <Image className="w-3 h-3 text-blue-600" /> {(item.photosBefore?.length || 0) + (item.photosAfter?.length || 0)} ภาพ
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            onClick={() => setSelected(item)}
                            className="p-1.5 text-blue-600 hover:bg-blue-100/60 rounded-xl transition-colors"
                            title="ดูรายละเอียด"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl max-h-[85vh] flex flex-col">
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900 text-base">เลือกอุปกรณ์เพื่อตรวจเช็ค</h3>
                <p className="text-xs text-gray-500">แตะที่อุปกรณ์เพื่อเปิดแบบฟอร์มตรวจสอบความปลอดภัย</p>
              </div>
              <button
                onClick={() => setShowEquipPicker(false)}
                className="text-gray-400 hover:text-gray-600 text-2xl font-bold w-8 h-8 rounded-full flex items-center justify-center"
              >
                &times;
              </button>
            </div>

            <div className="p-4 border-b border-gray-100">
              <input
                type="text"
                placeholder="ค้นหาตามรหัสเครื่อง (เช่น HR-001), หมายเลขเครื่อง, ชื่อ, พื้นที่, ผู้ดูแล..."
                className="input text-sm"
                autoFocus
                value={equipSearch}
                onChange={e => setEquipSearch(e.target.value)}
              />
            </div>

            <div className="p-4 overflow-y-auto space-y-2 flex-1">
              {selectableEquip.map(eq => (
                <div
                  key={eq._id || eq.id}
                  onClick={() => {
                    if (eq.isSuspended) return
                    setShowEquipPicker(false)
                    navigate(`/inspection/new/${eq._id || eq.id}`)
                  }}
                  className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-2 group ${
                    eq.isSuspended
                      ? 'border-amber-200 bg-amber-50/40 opacity-75 cursor-not-allowed'
                      : 'border-gray-200 hover:border-blue-500 hover:bg-blue-50/40 cursor-pointer'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-blue-700 text-xs px-2 py-0.5 bg-blue-100 rounded-md">
                        {eq.assetId}
                      </span>
                      <span className={`font-bold text-sm ${eq.isSuspended ? 'text-gray-600' : 'text-gray-900 group-hover:text-blue-700 transition-colors'}`}>
                        {eq.name}
                      </span>
                      {eq.isSuspended && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                          ⏸ งดใช้งานชั่วคราว
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>ประเภท: {eq.type}</span>
                      <span>·</span>
                      <span>แผนก: {eq.department}</span>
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
                  </div>

                  {eq.isSuspended ? (
                    <span className="text-xs font-semibold text-amber-700 bg-amber-100 px-3 py-1.5 rounded-xl whitespace-nowrap">
                      งดใช้งานชั่วคราว
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-blue-600 bg-blue-50 group-hover:bg-blue-600 group-hover:text-white px-3 py-1.5 rounded-xl transition-all whitespace-nowrap">
                      ตรวจเครื่องนี้ →
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Inspection Detail Modal */}
      {selected && <InspectionDetailModal item={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}

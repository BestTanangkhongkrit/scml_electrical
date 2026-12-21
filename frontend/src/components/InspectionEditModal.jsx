import { useState, useEffect, useRef } from 'react'
import api from '../utils/api'
import toast from 'react-hot-toast'
import { isDailyEquipment, formatPdLocationLabel } from '../utils/pdGroups'
import { formatDate } from '../utils/constants'
import { useDepartments } from '../contexts/DepartmentContext'
import PhotoAttachmentField, { MAX_UPLOAD_PHOTOS, prepareValidCompressedImages } from './PhotoAttachmentField'
import InspectionEditHistoryBox from './InspectionEditHistoryBox'
import { AlertCircle, AlertTriangle, Calendar, CheckCircle, Pencil, X } from 'lucide-react'

export async function confirmAndDeleteInspection(item, onDeleted) {
  if (!item) return false
  const assetId = item.equipmentAssetId || item.equipment?.assetId || '-'
  const when = formatDate(item.submittedAt)
  if (!confirm(`ยืนยันการลบผลการตรวจเช็ค ${assetId} (ตรวจเมื่อ ${when})?`)) {
    return false
  }
  try {
    await api.delete(`/inspections/${item._id || item.id}`)
    toast.success('ลบผลการตรวจเช็คสำเร็จ')
    await onDeleted?.()
    return true
  } catch (err) {
    toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาดในการลบผลการตรวจ')
    return false
  }
}

export default function InspectionEditModal({ item, onClose, onSaved }) {
  const { getDeptName } = useDepartments()
  const equip = item?.equipment || {}
  const assetId = item?.equipmentAssetId || equip.assetId || '-'
  const equipName = item?.equipmentName || equip.name || '-'
  const equipType = item?.equipmentCategory || equip.type || '-'
  const isDaily = Boolean(
    item?.inspectionFrequency === 'daily' || isDailyEquipment({ type: equipType })
  )

  const MAX_ITEM_PHOTOS = 5

  const [checklist, setChecklist] = useState(() =>
    Array.isArray(item?.checklist)
      ? item.checklist.map(c => ({
          item: c.item || '',
          status: c.status || 'pass',
          note: c.note || '',
          photos: Array.isArray(c.photos) ? c.photos.filter(Boolean) : [],
          photoUnavailable: Boolean(c.photoUnavailable),
          photoUnavailableReason: c.photoUnavailableReason || ''
        }))
      : []
  )
  const [responsibleArea, setResponsibleArea] = useState(item?.responsibleArea || '')
  const [inspectionDate, setInspectionDate] = useState(
    item?.inspectionDate || (item?.submittedAt ? String(item.submittedAt).slice(0, 10) : '')
  )
  const [inspectionMonth, setInspectionMonth] = useState(item?.inspectionMonth || '')
  const [defectDescription, setDefectDescription] = useState(item?.defectDescription || '')
  const [repairStatus, setRepairStatus] = useState(
    item?.repairStatus === 'repaired' ? 'repaired' : 'pending'
  )
  const [notes, setNotes] = useState(item?.notes || '')
  const [editReason, setEditReason] = useState('')

  const [existingPhotos, setExistingPhotos] = useState(() =>
    Array.isArray(item?.photosAfter) ? item.photosAfter.filter(Boolean) : []
  )
  const [newPhotoFiles, setNewPhotoFiles] = useState([])
  const [newPhotoPreviews, setNewPhotoPreviews] = useState([])
  const [photosDirty, setPhotosDirty] = useState(false)
  const [compressingPhotos, setCompressingPhotos] = useState(false)
  const [itemPhotoPreviews, setItemPhotoPreviews] = useState({})
  const [itemCompressing, setItemCompressing] = useState({})
  const previewUrlsRef = useRef([])
  const newPhotoFilesRef = useRef([])
  const itemPhotoFilesRef = useRef({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach(url => URL.revokeObjectURL(url))
      previewUrlsRef.current = []
    }
  }, [])

  if (!item) return null

  const hasAnyFail = checklist.some(c => c.status === 'fail')
  const computedResult = hasAnyFail
    ? (repairStatus === 'repaired' ? 'pass' : 'fail')
    : 'pass'

  const setCheckStatus = (idx, status) => {
    setChecklist(prev => prev.map((c, i) => (i === idx ? { ...c, status } : c)))
  }

  const setCheckNote = (idx, note) => {
    setChecklist(prev => prev.map((c, i) => (i === idx ? { ...c, note } : c)))
  }

  const toggleItemPhotoUnavailable = (idx, nextUnavailable) => {
    const flag = Boolean(nextUnavailable)
    if (flag) {
      const urls = itemPhotoPreviews[idx] || []
      urls.forEach(u => {
        URL.revokeObjectURL(u)
        previewUrlsRef.current = previewUrlsRef.current.filter(p => p !== u)
      })
      itemPhotoFilesRef.current = { ...itemPhotoFilesRef.current, [idx]: [] }
      setItemPhotoPreviews(prev => ({ ...prev, [idx]: [] }))
    }
    setChecklist(prev =>
      prev.map((c, i) =>
        i === idx
          ? {
              ...c,
              photos: flag ? [] : c.photos,
              photoUnavailable: flag,
              photoUnavailableReason: flag ? (c.photoUnavailableReason || '') : ''
            }
          : c
      )
    )
  }

  const setItemPhotoUnavailableReason = (idx, reason) => {
    setChecklist(prev => prev.map((c, i) => (i === idx ? { ...c, photoUnavailableReason: reason } : c)))
  }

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

  const anyItemCompressing = Object.values(itemCompressing).some(Boolean)
  const isAnyCompressing = compressingPhotos || anyItemCompressing
  const totalNewItemPhotoFiles = checklist.reduce(
    (sum, _, i) => sum + ((itemPhotoFilesRef.current[i] || []).length),
    0
  )

  const handleItemPhotoSelect = async (idx, files) => {
    const existingItemPhotos = Array.isArray(checklist[idx]?.photos) ? checklist[idx].photos : []
    const currentNew = itemPhotoFilesRef.current[idx] || []
    const accepted = await prepareValidCompressedImages(
      files,
      existingItemPhotos.length + currentNew.length,
      MAX_ITEM_PHOTOS
    )
    if (accepted.length === 0) return
    const urls = accepted.map(file => URL.createObjectURL(file))
    previewUrlsRef.current.push(...urls)
    itemPhotoFilesRef.current = {
      ...itemPhotoFilesRef.current,
      [idx]: [...currentNew, ...accepted]
    }
    setItemPhotoPreviews(prev => ({
      ...prev,
      [idx]: [...(prev[idx] || []), ...urls]
    }))
  }

  const handleRemoveExistingItemPhoto = (idx, photoIndex) => {
    setChecklist(prev =>
      prev.map((c, i) =>
        i === idx
          ? { ...c, photos: (Array.isArray(c.photos) ? c.photos : []).filter((_, pi) => pi !== photoIndex) }
          : c
      )
    )
  }

  const handleRemoveNewItemPhoto = (idx, photoIndex) => {
    const urls = itemPhotoPreviews[idx] || []
    const urlToRevoke = urls[photoIndex]
    if (urlToRevoke) {
      URL.revokeObjectURL(urlToRevoke)
      previewUrlsRef.current = previewUrlsRef.current.filter(u => u !== urlToRevoke)
    }
    const nextFiles = (itemPhotoFilesRef.current[idx] || []).filter((_, i) => i !== photoIndex)
    itemPhotoFilesRef.current = { ...itemPhotoFilesRef.current, [idx]: nextFiles }
    setItemPhotoPreviews(prev => ({
      ...prev,
      [idx]: (prev[idx] || []).filter((_, i) => i !== photoIndex)
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (isAnyCompressing) {
      toast.error('กรุณารอการย่อขนาดรูปภาพสักครู่')
      return
    }
    if (hasAnyFail && !defectDescription.trim()) {
      toast.error('กรุณาระบุรายละเอียดข้อบกพร่องที่พบ')
      return
    }

    setSaving(true)
    try {
      const inspId = item._id || item.id
      const effectiveMonth = isDaily && /^\d{4}-\d{2}-\d{2}$/.test(inspectionDate)
        ? inspectionDate.slice(0, 7)
        : inspectionMonth

      let res
      const filesToSend = newPhotoFilesRef.current
      const itemCounts = checklist.map((_, i) => (itemPhotoFilesRef.current[i] || []).length)
      const hasNewItemPhotos = itemCounts.some(c => c > 0)

      if (photosDirty || filesToSend.length > 0 || hasNewItemPhotos) {
        const fd = new FormData()
        fd.append('checklist', JSON.stringify(checklist))
        fd.append('responsibleArea', responsibleArea)
        fd.append('inspectionMonth', effectiveMonth)
        if (inspectionDate) fd.append('inspectionDate', inspectionDate)
        fd.append('defectDescription', hasAnyFail ? defectDescription : '')
        fd.append('repairStatus', hasAnyFail ? repairStatus : 'none')
        fd.append('notes', notes)
        fd.append('editReason', editReason)
        if (photosDirty || filesToSend.length > 0) {
          fd.append('photosUpdated', 'true')
          fd.append('existingPhotosAfter', JSON.stringify(existingPhotos))
          filesToSend.forEach(file => fd.append('photosAfter', file))
        }
        if (hasNewItemPhotos) {
          fd.append('itemPhotoCounts', JSON.stringify(itemCounts))
          checklist.forEach((_, i) => {
            const list = itemPhotoFilesRef.current[i] || []
            list.forEach(file => fd.append('itemPhotos', file))
          })
        }

        res = await api.put(`/inspections/${inspId}`, fd)
      } else {
        res = await api.put(`/inspections/${inspId}`, {
          checklist,
          responsibleArea,
          inspectionMonth: effectiveMonth,
          ...(inspectionDate ? { inspectionDate } : {}),
          defectDescription: hasAnyFail ? defectDescription : '',
          repairStatus: hasAnyFail ? repairStatus : 'none',
          notes,
          editReason
        })
      }

      toast.success(res.data?.message || 'แก้ไขผลการตรวจเช็คสำเร็จ')
      onSaved?.(res.data?.data)
    } catch (err) {
      toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาดในการแก้ไขผลการตรวจ')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="p-5 sm:p-6 border-b border-gray-100 flex items-center justify-between gap-3 bg-gray-50/70 rounded-t-3xl sticky top-0 z-10">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-gray-900 flex items-center gap-2">
              <Pencil className="w-4 h-4 text-blue-600 flex-shrink-0" />
              แก้ไขผลการตรวจเช็ค (Admin)
            </h2>
            <p className="text-xs text-gray-500 mt-0.5 truncate">
              <span className="font-mono font-bold text-blue-700">{assetId}</span> · {equipName} · แผนก {item.department}
              {formatPdLocationLabel(equip) ? ` (${formatPdLocationLabel(equip)})` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-200/60 transition-colors"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
          {/* Meta row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="bg-blue-50/60 border border-blue-100 rounded-2xl p-3 sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
              <span>ผู้ตรวจเดิม: <strong className="text-gray-900">{item.inspectorName || '-'}</strong></span>
              <span>ตรวจเมื่อ: <strong className="text-gray-900">{formatDate(item.submittedAt)}</strong></span>
              <span>แผนก: <strong className="text-gray-900">{getDeptName(item.department)}</strong></span>
            </div>

            {isDaily ? (
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-sky-600" /> วันที่ตรวจเช็ค (รายวัน)
                </label>
                <input
                  type="date"
                  className="input text-sm"
                  value={inspectionDate}
                  onChange={e => setInspectionDate(e.target.value)}
                  required
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  รอบเดือนตรวจเช็ค
                </label>
                <input
                  type="month"
                  className="input text-sm"
                  value={inspectionMonth}
                  onChange={e => setInspectionMonth(e.target.value)}
                  required
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                พื้นที่รับผิดชอบ (Area)
              </label>
              <input
                type="text"
                className="input text-sm"
                value={responsibleArea}
                onChange={e => setResponsibleArea(e.target.value)}
                placeholder="ระบุพื้นที่รับผิดชอบ..."
              />
            </div>
          </div>

          {/* Checklist items */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-gray-900 text-sm">
                รายการตรวจเช็ค ({checklist.length} ข้อ)
              </h3>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                computedResult === 'pass'
                  ? 'bg-green-100 text-green-700 border border-green-200'
                  : 'bg-red-100 text-red-700 border border-red-200'
              }`}>
                {computedResult === 'pass' ? '✓ ผ่านเกณฑ์' : '✗ ไม่ผ่านเกณฑ์'}
              </span>
            </div>

            <div className="space-y-2">
              {checklist.map((c, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-2xl border space-y-2 ${
                    c.status === 'fail'
                      ? 'bg-red-50/70 border-red-200'
                      : c.status === 'na'
                      ? 'bg-slate-50 border-slate-200'
                      : 'bg-green-50/40 border-green-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-gray-800">{c.item}</span>
                    <div className="grid grid-cols-3 gap-1.5 w-full sm:w-auto sm:min-w-[255px] flex-shrink-0">
                      {[
                        { val: 'pass', label: 'ผ่าน', icon: CheckCircle, activeCls: 'bg-green-600 text-white border-green-600' },
                        { val: 'fail', label: 'ไม่ผ่าน', icon: AlertCircle, activeCls: 'bg-red-600 text-white border-red-600' },
                        { val: 'na', label: 'N/A', icon: null, activeCls: 'bg-slate-600 text-white border-slate-600' }
                      ].map(opt => {
                        const OptIcon = opt.icon
                        return (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() => setCheckStatus(idx, opt.val)}
                            className={`w-full h-9 px-2 rounded-full text-xs font-bold border-2 transition-all inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                              c.status === opt.val
                                ? opt.activeCls
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-gray-100'
                            }`}
                          >
                            {OptIcon && <OptIcon className="w-3.5 h-3.5 flex-shrink-0" />}
                            <span>{opt.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  {c.status === 'fail' && (
                    <input
                      type="text"
                      className="input text-xs bg-white border-red-200"
                      placeholder="หมายเหตุจุดชำรุดในข้อนี้..."
                      value={c.note || ''}
                      onChange={e => setCheckNote(idx, e.target.value)}
                    />
                  )}
                  {(c.status !== 'na' || (Array.isArray(c.photos) && c.photos.length > 0) || (itemPhotoPreviews[idx] || []).length > 0) && (
                    <div className="pt-1 border-t border-gray-200/70">
                      <PhotoAttachmentField
                        compact
                        label={`รูปภาพข้อที่ ${idx + 1} (${(c.photos?.length || 0) + (itemPhotoPreviews[idx]?.length || 0)}/${MAX_ITEM_PHOTOS})`}
                        existingPhotos={c.photos || []}
                        newPhotoPreviews={itemPhotoPreviews[idx] || []}
                        maxPhotos={MAX_ITEM_PHOTOS}
                        cameraLabel="ถ่ายรูปข้อนี้"
                        uploadLabel="เลือกรูปข้อนี้"
                        photoUnavailable={Boolean(c.photoUnavailable)}
                        photoUnavailableLabel="ไม่สามารถถ่ายรูปได้"
                        photoUnavailableNote={c.photoUnavailableReason || ''}
                        onTogglePhotoUnavailable={(val) => toggleItemPhotoUnavailable(idx, val)}
                        onChangePhotoUnavailableNote={(val) => setItemPhotoUnavailableReason(idx, val)}
                        onSelectFiles={(files) => handleItemPhotoSelect(idx, files)}
                        onRemoveExisting={(pi) => handleRemoveExistingItemPhoto(idx, pi)}
                        onRemoveNew={(pi) => handleRemoveNewItemPhoto(idx, pi)}
                        onCompressingChange={(busy) => setItemCompressing(prev => ({ ...prev, [idx]: busy }))}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Defect & repair section */}
          {hasAnyFail && (
            <div className="bg-red-50/80 p-4 rounded-2xl border border-red-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-red-900 text-xs sm:text-sm flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                  รายละเอียดข้อบกพร่องและสถานะการซ่อม
                </span>
                <select
                  className="input w-auto text-xs font-bold bg-white border-red-200 py-1.5"
                  value={repairStatus}
                  onChange={e => setRepairStatus(e.target.value)}
                >
                  <option value="pending">รอการซ่อม</option>
                  <option value="repaired">ซ่อมแซมแล้ว (ปรับเป็นผ่านเกณฑ์)</option>
                </select>
              </div>
              <textarea
                className="input bg-white text-xs sm:text-sm h-20 resize-y border-red-200"
                placeholder="ระบุรายละเอียดข้อบกพร่องที่พบ..."
                value={defectDescription}
                onChange={e => setDefectDescription(e.target.value)}
                required
              />
            </div>
          )}

          {/* Photos */}
          <PhotoAttachmentField
            label="ภาพถ่ายหลักฐานหลังการตรวจ"
            existingPhotos={existingPhotos}
            newPhotoPreviews={newPhotoPreviews}
            cameraLabel="ถ่ายภาพหลักฐานใหม่"
            uploadLabel="เลือกรูปหลักฐานจากเครื่อง"
            helperText={`ระบบจะย่อขนาดรูปภาพให้อัตโนมัติ (สูงสุด ${MAX_UPLOAD_PHOTOS} ภาพ)`}
            onSelectFiles={handlePhotoSelect}
            onRemoveExisting={handleRemoveExistingPhoto}
            onRemoveNew={handleRemoveNewPhoto}
            onCompressingChange={setCompressingPhotos}
          />

          {/* Notes & edit reason */}
          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                หมายเหตุเพิ่มเติมของผลการตรวจ
              </label>
              <textarea
                className="input text-xs sm:text-sm h-16 resize-y"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="หมายเหตุหรือข้อเสนอแนะ..."
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                เหตุผลการแก้ไข (บันทึกในประวัติการแก้ไข)
              </label>
              <input
                type="text"
                className="input text-xs sm:text-sm"
                value={editReason}
                onChange={e => setEditReason(e.target.value)}
                placeholder="เช่น ผู้ตรวจบันทึกข้อที่ 3 ผิดพลาด, อัปเดตภาพถ่ายหลักฐาน..."
              />
            </div>
          </div>

          {/* Existing Edit History */}
          <InspectionEditHistoryBox editHistory={item.editHistory} />

          <div className="flex gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary flex-1 py-2.5 text-sm">
              ยกเลิก
            </button>
            <button type="submit" disabled={saving || isAnyCompressing} className="btn-primary flex-1 py-2.5 text-sm flex items-center justify-center gap-1.5 disabled:opacity-50">
              <CheckCircle className="w-4 h-4" />
              {isAnyCompressing ? 'กำลังย่อขนาดรูปภาพ...' : saving ? ((newPhotoFiles.length > 0 || totalNewItemPhotoFiles > 0) ? 'กำลังอัปโหลดรูปและบันทึก...' : 'กำลังบันทึก...') : 'บันทึกการแก้ไข'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

import { useState, useEffect } from 'react'
import api from '../../utils/api'
import toast from 'react-hot-toast'
import {
  ListChecks, Plus, Search, Pencil, Trash2, RotateCcw, ArrowUp, ArrowDown,
  X, CheckCircle2, CheckCircle, AlertCircle, Calendar, Sparkles, SlidersHorizontal, Eye, EyeOff, Camera, CameraOff
} from 'lucide-react'

function isNonVisualItemText(text = '') {
  return /^\s*(?:ไม่มี)?เสียง(?:ผิดปกติ|ดัง|มอเตอร์)/i.test(String(text || '').trim())
}

function getDefaultItemRequirePhoto(text, fallbackRequirePhoto = true) {
  if (!fallbackRequirePhoto) return false
  return !isNonVisualItemText(text)
}

const FALLBACK_DEFAULT_ITEMS = [
  'สภาพตัวเครื่อง (ไม่มีรอยแตก/บุบ/เป็นสนิม หรือฉีกขาด)',
  'ฉนวนสายไฟ (ไม่ฉีกขาด/ไม่มีรอยไหม้/ไม่มีการต่อสายแบบเปลือย)',
  'เต้าเสียบและปลั๊ก (สภาพสมบูรณ์ ไม่แตกร้าว เป็นปลั๊ก 3 ขา)',
  'สวิตช์และปุ่มเปิด-ปิด (ทำงานได้เป็นปกติ ไม่ติดขัด ไม่ค้าง)',
  'ระบบสายดิน/กราวด์ (มีการติดตั้งสายดินหรือผ่านเบรกเกอร์ ELCB ป้องกันไฟดูด)',
  'สภาพพื้นที่และการจัดวาง (วางบนพื้นที่มั่นคง ไม่ลาดเอียง ไม่เปียกชื้น ไม่มีน้ำขัง)',
  'การจัดเก็บสายไฟ (เป็นระเบียบ ไม่กีดขวางทางเดิน ป้องกันการสะดุด)'
]

function EquipmentTypeModal({ initialType, usageCount = 0, defaultItemsPreset = FALLBACK_DEFAULT_ITEMS, onClose, onSaved }) {
  const isEdit = Boolean(initialType?._id || initialType?.id)

  const [name, setName] = useState(initialType?.name || '')
  const [description, setDescription] = useState(
    initialType?.description || "ตามมาตรฐาน SCML / JDE Peet's Inspection Check Sheet"
  )
  const [frequency, setFrequency] = useState(initialType?.frequency === 'daily' ? 'daily' : 'monthly')
  const [optionStyle, setOptionStyle] = useState(
    initialType?.optionStyle === 'normal_abnormal' ? 'normal_abnormal' : 'pass_fail'
  )
  const [allowNa, setAllowNa] = useState(initialType ? initialType.allowNa !== false : true)
  const [requirePhoto, setRequirePhoto] = useState(initialType ? initialType.requirePhoto !== false : true)
  const [isActive, setIsActive] = useState(initialType ? initialType.isActive !== false : true)
  const [items, setItems] = useState(() => {
    const rawItems = Array.isArray(initialType?.items) && initialType.items.length > 0
      ? initialType.items
      : defaultItemsPreset
    const rawFlags = Array.isArray(initialType?.itemPhotoRequired) ? initialType.itemPhotoRequired : []
    const baseReq = initialType ? initialType.requirePhoto !== false : true
    return rawItems.map((text, idx) => ({
      text: String(text || ''),
      requirePhoto: typeof rawFlags[idx] === 'boolean'
        ? rawFlags[idx]
        : getDefaultItemRequirePhoto(text, baseReq)
    }))
  })
  const [newItemText, setNewItemText] = useState('')
  const [newItemRequirePhoto, setNewItemRequirePhoto] = useState(true)
  const [saving, setSaving] = useState(false)

  const handleItemChange = (idx, value) => {
    setItems(prev => prev.map((it, i) => (i === idx ? { ...it, text: value } : it)))
  }

  const handleToggleItemPhoto = (idx) => {
    setItems(prev => prev.map((it, i) => (i === idx ? { ...it, requirePhoto: !it.requirePhoto } : it)))
  }

  const handleSetAllItemsPhoto = (flag) => {
    setItems(prev => prev.map(it => ({ ...it, requirePhoto: flag })))
  }

  const handleMoveItem = (idx, delta) => {
    const target = idx + delta
    if (target < 0 || target >= items.length) return
    setItems(prev => {
      const copy = [...prev]
      const temp = copy[idx]
      copy[idx] = copy[target]
      copy[target] = temp
      return copy
    })
  }

  const handleRemoveItem = (idx) => {
    if (items.length <= 1) {
      toast.error('ต้องมีหัวข้อตรวจเช็คอย่างน้อย 1 ข้อ')
      return
    }
    setItems(prev => prev.filter((_, i) => i !== idx))
  }

  const handleAddItem = () => {
    const trimmed = newItemText.trim()
    if (!trimmed) {
      toast.error('กรุณากรอกข้อความหัวข้อตรวจเช็คก่อนเพิ่ม')
      return
    }
    setItems(prev => [
      ...prev,
      {
        text: trimmed,
        requirePhoto: newItemRequirePhoto && !isNonVisualItemText(trimmed)
      }
    ])
    setNewItemText('')
    setNewItemRequirePhoto(true)
  }

  const handleApplyDefaultPreset = () => {
    setItems(prev => {
      const existingSet = new Set(prev.map(it => it.text.trim()).filter(Boolean))
      const extras = defaultItemsPreset
        .filter(s => !existingSet.has(s.trim()))
        .map(s => ({ text: s, requirePhoto: getDefaultItemRequirePhoto(s, requirePhoto) }))
      if (extras.length === 0) {
        toast('หัวข้อมาตรฐานพื้นฐานครบอยู่ในรายการแล้ว')
        return prev
      }
      toast.success(`เพิ่มหัวข้อมาตรฐานพื้นฐานอีก ${extras.length} ข้อ`)
      return [...prev.filter(it => it.text.trim()), ...extras]
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const cleanName = name.trim()
    if (!cleanName) {
      toast.error('กรุณาระบุชื่อประเภทอุปกรณ์ไฟฟ้า')
      return
    }

    const validRows = items
      .map(it => ({ text: it.text.trim(), requirePhoto: Boolean(it.requirePhoto) }))
      .filter(it => it.text)
    if (validRows.length === 0) {
      toast.error('ต้องมีหัวข้อตรวจเช็คอย่างน้อย 1 ข้อ')
      return
    }

    setSaving(true)
    try {
      const payload = {
        name: cleanName,
        description: description.trim(),
        frequency,
        optionStyle,
        allowNa,
        requirePhoto,
        isActive,
        items: validRows.map(r => r.text),
        itemPhotoRequired: validRows.map(r => r.requirePhoto)
      }

      if (isEdit) {
        const res = await api.put(`/equipment-types/${initialType._id || initialType.id}`, payload)
        toast.success(res.data?.message || 'บันทึกการแก้ไขเช็คลิสต์สำเร็จ')
      } else {
        const res = await api.post('/equipment-types', payload)
        toast.success(res.data?.message || 'เพิ่มประเภทอุปกรณ์ใหม่สำเร็จ')
      }
      onSaved?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถบันทึกข้อมูลได้')
    } finally {
      setSaving(false)
    }
  }

  const passLabel = optionStyle === 'normal_abnormal' ? 'ปกติ' : 'ผ่าน'
  const failLabel = optionStyle === 'normal_abnormal' ? 'ผิดปกติ' : 'ไม่ผ่าน'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-gray-100 flex items-center justify-between gap-3 bg-gray-50/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-blue-100 text-blue-700 flex-shrink-0">
              <ListChecks className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 truncate">
                {isEdit ? `แก้ไขประเภท & เช็คลิสต์: ${initialType.name}` : 'เพิ่มประเภทอุปกรณ์ไฟฟ้าและเช็คลิสต์ใหม่'}
              </h2>
              <p className="text-xs text-gray-500">
                กำหนดชื่อประเภท รูปแบบการตรวจ และรายการข้อตรวจเช็คหน้างาน
              </p>
            </div>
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Section 1: Basic Type Info */}
          <div className="space-y-3.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> 1. ข้อมูลประเภทอุปกรณ์ไฟฟ้า
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  ชื่อประเภทอุปกรณ์ไฟฟ้า <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  className="input text-sm font-semibold"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="เช่น เครื่องปรับอากาศ, หม้อแปลงไฟฟ้า, เครื่องอัดลม..."
                  required
                />
                {isEdit && initialType.name !== name.trim() && usageCount > 0 && name.trim() && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-1.5">
                    กำลังใช้งานกับอุปกรณ์ <strong>{usageCount}</strong> เครื่อง — เมื่อเปลี่ยนชื่อประเภท ระบบจะอัปเดตทะเบียนอุปกรณ์และประวัติการตรวจให้ตรงกันโดยอัตโนมัติ
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  คำอธิบายแบบฟอร์ม / มาตรฐานอ้างอิง
                </label>
                <input
                  type="text"
                  className="input text-xs sm:text-sm"
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="เช่น ตามมาตรฐาน SCML / JDE Peet's"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  สถานะการใช้งานในการลงทะเบียน
                </label>
                <select
                  className="input text-xs sm:text-sm"
                  value={isActive ? 'active' : 'hidden'}
                  onChange={e => setIsActive(e.target.value === 'active')}
                >
                  <option value="active">เปิดใช้งาน (แสดงในตัวเลือกเพิ่มอุปกรณ์)</option>
                  <option value="hidden">ซ่อนชั่วคราว (คงข้อมูลเครื่องเดิมไว้ในระบบ)</option>
                </select>
              </div>
            </div>
          </div>

          <hr className="border-gray-100" />

          {/* Section 2: Checklist Format */}
          <div className="space-y-3.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5" /> 2. รูปแบบของเช็คลิสต์และการตรวจ
            </h3>

            {/* Frequency cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFrequency('monthly')}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                  frequency === 'monthly'
                    ? 'border-blue-600 bg-blue-50/70 shadow-xs'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs sm:text-sm text-gray-900">ตรวจเช็คประจำเดือน (Monthly)</span>
                  <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                    frequency === 'monthly' ? 'border-blue-600 bg-blue-600' : 'border-gray-300'
                  }`}>
                    {frequency === 'monthly' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </span>
                </div>
                <p className="text-[11px] text-gray-500 mt-1">
                  แบบตรวจประจำเดือนมาตรฐาน ตรวจเดือนละ 1 ครั้งและสามารถขอเบิกสติกเกอร์ได้
                </p>
              </button>

              <button
                type="button"
                onClick={() => setFrequency('daily')}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                  frequency === 'daily'
                    ? 'border-sky-600 bg-sky-50/70 shadow-xs'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs sm:text-sm text-gray-900 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-sky-600" /> รายวัน → สรุปรายเดือน (Daily)
                  </span>
                  <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                    frequency === 'daily' ? 'border-sky-600 bg-sky-600' : 'border-gray-300'
                  }`}>
                    {frequency === 'daily' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </span>
                </div>
                <p className="text-[11px] text-gray-500 mt-1">
                  บันทึกผลตรวจเป็นรายวันพร้อมแสดงในตารางปฏิทินรายวันและสรุปผลเป็นรายเดือน
                </p>
              </button>
            </div>

            {/* Answer Option Format & Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl border border-gray-200 bg-gray-50/60 space-y-2">
                <label className="block text-xs font-bold text-gray-800">
                  รูปแบบตัวเลือกคำตอบในแต่ละข้อ
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOptionStyle('pass_fail')}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                      optionStyle === 'pass_fail'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    ผ่าน / ไม่ผ่าน
                  </button>
                  <button
                    type="button"
                    onClick={() => setOptionStyle('normal_abnormal')}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                      optionStyle === 'normal_abnormal'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    ปกติ / ผิดปกติ
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl border border-gray-200 bg-gray-50/60 space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={allowNa}
                    onChange={e => setAllowNa(e.target.checked)}
                    className="mt-0.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <div>
                    <div className="font-bold text-gray-800">เปิดใช้ตัวเลือก "N/A"</div>
                    <div className="text-[11px] text-gray-500">หากปิด ผู้ตรวจต้องเลือก 2 สถานะหลักให้ครบทุกข้อ</div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={requirePhoto}
                    onChange={e => setRequirePhoto(e.target.checked)}
                    className="mt-0.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <div>
                    <div className="font-bold text-gray-800 flex items-center gap-1">
                      <Camera className="w-3.5 h-3.5 text-blue-600" />
                      ต้องมีภาพถ่ายหลักฐานในการตรวจเช็ค
                    </div>
                    <div className="text-[11px] text-gray-500">ใช้ร่วมกับการกำหนดแนบรูปรายข้อด้านล่าง (หากปิด หัวข้อที่เปิดไว้สามารถตรวจเช็กโดยข้ามการแนบรูปได้)</div>
                  </div>
                </label>
              </div>
            </div>

            {/* Live Preview */}
            <div className="p-3.5 rounded-2xl border border-dashed border-blue-200 bg-blue-50/35">
              <div className="text-[11px] font-bold text-blue-800 mb-2">
                ตัวอย่างปุ่มในหน้าตรวจเช็คจริงของผู้ตรวจ:
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-xl border border-gray-200">
                <div className="space-y-0.5">
                  <span className="text-xs font-semibold text-gray-800 block">
                    1. {items[0]?.text?.trim() || 'หัวข้อตรวจสอบตัวอย่าง'}
                  </span>
                  <span className="text-[10px] text-blue-700 font-medium inline-flex items-center gap-1">
                    {items[0]?.requirePhoto !== false ? (
                      <>
                        <Camera className="w-3 h-3" /> เมื่อเลือก {passLabel}/{failLabel} ต้องแนบรูปข้อนี้ (เลือก N/A ไม่ต้องแนบ)
                      </>
                    ) : (
                      <>
                        <CameraOff className="w-3 h-3 text-slate-500" /> <span className="text-slate-500">ข้อนี้ยกเว้นการแนบรูป</span>
                      </>
                    )}
                  </span>
                </div>
                <div className={`grid gap-1.5 w-full sm:w-auto flex-shrink-0 ${allowNa ? 'grid-cols-3 sm:min-w-[240px]' : 'grid-cols-2 sm:min-w-[160px]'}`}>
                  <span className="h-9 px-2.5 rounded-full bg-green-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap">
                    <CheckCircle className="w-3.5 h-3.5 flex-shrink-0" /> {passLabel}
                  </span>
                  <span className="h-9 px-2.5 rounded-full bg-white border-2 border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap">
                    <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" /> {failLabel}
                  </span>
                  {allowNa && (
                    <span className="h-9 px-2.5 rounded-full bg-white border-2 border-slate-200 text-slate-600 text-xs font-bold inline-flex items-center justify-center whitespace-nowrap">
                      N/A
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <hr className="border-gray-100" />

          {/* Section 3: Checklist Items */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> 3. รายการข้อตรวจเช็ค ({items.length} ข้อ)
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  กำหนดรายข้อได้ว่าจะให้ผู้ตรวจถ่าย/แนบรูปภาพเมื่อเลือก {passLabel}/{failLabel} หรือไม่ (เช่น เสียง หรือจุดที่อยู่สูงให้ตั้งเป็น "ไม่ต้องแนบรูป")
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSetAllItemsPhoto(true)}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition-colors"
                >
                  แนบรูปทุกข้อ
                </button>
                <button
                  type="button"
                  onClick={() => handleSetAllItemsPhoto(false)}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 transition-colors"
                >
                  ปิดรูปทุกข้อ
                </button>
                <button
                  type="button"
                  onClick={handleApplyDefaultPreset}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition-colors"
                >
                  + เพิ่มหัวข้อมาตรฐานพื้นฐาน 7 ข้อ
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {items.map((itemObj, idx) => (
                <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-2 bg-gray-50 p-2.5 rounded-xl border border-gray-200">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="w-7 text-center font-mono text-xs font-bold text-gray-500 flex-shrink-0">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={itemObj.text}
                      onChange={e => handleItemChange(idx, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.preventDefault()
                      }}
                      className="input text-xs sm:text-sm bg-white flex-1 py-1.5"
                      placeholder={`ระบุรายละเอียดข้อตรวจเช็คที่ ${idx + 1}...`}
                    />
                  </div>
                  <div className="flex items-center justify-end gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleItemPhoto(idx)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap ${
                        itemObj.requirePhoto
                          ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                          : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                      title={itemObj.requirePhoto ? 'คลิกเพื่อเปลี่ยนเป็นไม่ต้องแนบรูปในข้อนี้' : 'คลิกเพื่อเปลี่ยนเป็นต้องแนบรูปในข้อนี้'}
                    >
                      {itemObj.requirePhoto ? (
                        <>
                          <Camera className="w-3.5 h-3.5 text-blue-600" />
                          <span>ต้องแนบรูป</span>
                        </>
                      ) : (
                        <>
                          <CameraOff className="w-3.5 h-3.5 text-slate-400" />
                          <span>ไม่ต้องแนบรูป</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveItem(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-500 hover:text-blue-600 disabled:opacity-35"
                      title="เลื่อนขึ้น"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveItem(idx, 1)}
                      disabled={idx === items.length - 1}
                      className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-500 hover:text-blue-600 disabled:opacity-35"
                      title="เลื่อนลง"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-400 hover:text-red-600 hover:border-red-200"
                      title="ลบข้อนี้"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add new checklist item */}
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="text"
                value={newItemText}
                onChange={e => setNewItemText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddItem()
                  }
                }}
                className="input text-xs sm:text-sm flex-1"
                placeholder="พิมพ์หัวข้อเช็คลิสต์ที่ต้องการเพิ่มเติม แล้วกด + เพิ่มหัวข้อ..."
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNewItemRequirePhoto(v => !v)}
                  className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap ${
                    newItemRequirePhoto
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-gray-100 text-slate-600 border-gray-200'
                  }`}
                >
                  {newItemRequirePhoto ? <Camera className="w-3.5 h-3.5" /> : <CameraOff className="w-3.5 h-3.5" />}
                  <span>{newItemRequirePhoto ? 'ต้องแนบรูป' : 'ไม่ต้องแนบรูป'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="btn-secondary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 text-blue-600" /> เพิ่มหัวข้อ
                </button>
              </div>
            </div>
          </div>

          {/* Sticky modal footer buttons inside form */}
          <div className="flex gap-2.5 pt-3 border-t border-gray-100">
            <button type="button" onClick={onClose} className="btn-secondary flex-1 py-2.5 text-sm">
              ยกเลิก
            </button>
            <button type="submit" disabled={saving} className="btn-primary flex-1 py-2.5 text-sm">
              {saving ? 'กำลังบันทึก...' : isEdit ? 'บันทึกการแก้ไข' : 'สร้างประเภทและเช็คลิสต์'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function EquipmentTypesPage() {
  const [types, setTypes] = useState([])
  const [usageCounts, setUsageCounts] = useState({})
  const [defaultPreset, setDefaultPreset] = useState(FALLBACK_DEFAULT_ITEMS)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterMode, setFilterMode] = useState('all') // 'all' | 'monthly' | 'daily' | 'custom' | 'hidden'
  const [modalTarget, setModalTarget] = useState(null) // null | 'create' | typeObj
  const [expandedIds, setExpandedIds] = useState(() => new Set())

  const loadTypes = async () => {
    setLoading(true)
    try {
      const [res, presetRes] = await Promise.all([
        api.get('/equipment-types', { params: { includeInactive: 'true' } }),
        api.get('/equipment-types/default-checklist').catch(() => null)
      ])
      setTypes(res.data?.data || [])
      setUsageCounts(res.data?.usageCounts || {})
      if (Array.isArray(presetRes?.data?.data) && presetRes.data.data.length > 0) {
        setDefaultPreset(presetRes.data.data)
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถโหลดข้อมูลประเภทอุปกรณ์ได้')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadTypes()
  }, [])

  const toggleExpand = (id) => {
    setExpandedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleToggleActive = async (t) => {
    const id = t._id || t.id
    try {
      await api.put(`/equipment-types/${id}`, { isActive: t.isActive === false })
      toast.success(
        t.isActive === false
          ? `เปิดใช้งานประเภท "${t.name}" เรียบร้อย`
          : `ซ่อนประเภท "${t.name}" จากตัวเลือกเพิ่มอุปกรณ์ใหม่แล้ว`
      )
      loadTypes()
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถเปลี่ยนสถานะได้')
    }
  }

  const handleResetBuiltin = async (t) => {
    if (!confirm(`รีเซ็ตเช็คลิสต์ของ "${t.name}" กลับเป็นค่ามาตรฐาน SCML / JDE Peet's หรือไม่?`)) return
    try {
      const res = await api.post(`/equipment-types/${t._id || t.id}/reset`)
      toast.success(res.data?.message || 'รีเซ็ตเช็คลิสต์เรียบร้อย')
      loadTypes()
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถรีเซ็ตได้')
    }
  }

  const handleDeleteCustom = async (t) => {
    if (!confirm(`ยืนยันการลบประเภทอุปกรณ์ "${t.name}" ออกจากระบบ?`)) return
    try {
      const res = await api.delete(`/equipment-types/${t._id || t.id}`)
      toast.success(res.data?.message || 'ลบประเภทอุปกรณ์สำเร็จ')
      loadTypes()
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถลบประเภทอุปกรณ์ได้')
    }
  }

  const filteredTypes = types.filter((t) => {
    if (filterMode === 'monthly' && t.frequency === 'daily') return false
    if (filterMode === 'daily' && t.frequency !== 'daily') return false
    if (filterMode === 'custom' && t.isBuiltin) return false
    if (filterMode === 'hidden' && t.isActive !== false) return false

    const q = search.trim().toLowerCase()
    if (!q) return true
    if (String(t.name || '').toLowerCase().includes(q)) return true
    if (String(t.description || '').toLowerCase().includes(q)) return true
    return Array.isArray(t.items) && t.items.some(it => String(it).toLowerCase().includes(q))
  })

  const dailyCount = types.filter(t => t.frequency === 'daily').length
  const customCount = types.filter(t => !t.isBuiltin).length

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-gray-200/80 shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 flex items-center gap-2">
              <ListChecks className="w-6 h-6 text-blue-600" />
              จัดการประเภทอุปกรณ์และเช็คลิสต์
            </h1>
            <span className="bg-blue-100 text-blue-800 text-xs font-bold px-2.5 py-0.5 rounded-full">
              ทั้งหมด {types.length} ประเภท
            </span>
            {dailyCount > 0 && (
              <span className="bg-sky-100 text-sky-800 text-xs font-bold px-2.5 py-0.5 rounded-full border border-sky-200">
                ตรวจรายวัน {dailyCount} ประเภท
              </span>
            )}
            {customCount > 0 && (
              <span className="bg-indigo-100 text-indigo-800 text-xs font-bold px-2.5 py-0.5 rounded-full border border-indigo-200">
                เพิ่มเอง {customCount} ประเภท
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            เพิ่มประเภทอุปกรณ์ไฟฟ้าใหม่ แก้ไข/เพิ่มเติมข้อตรวจเช็ค และปรับรูปแบบเช็คลิสต์สำหรับ Admin
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalTarget('create')}
          className="btn-primary flex items-center gap-2 text-sm px-5 py-2.5 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" /> เพิ่มประเภทอุปกรณ์ใหม่
        </button>
      </div>

      {/* Search & Filter */}
      <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              className="input pl-10 text-sm"
              placeholder="ค้นหาชื่อประเภทอุปกรณ์ หรือข้อความในหัวข้อเช็คลิสต์..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'all', label: `ทั้งหมด (${types.length})` },
            { key: 'monthly', label: `ตรวจรายเดือน (${types.filter(t => t.frequency !== 'daily').length})` },
            { key: 'daily', label: `ตรวจรายวัน (${dailyCount})` },
            { key: 'custom', label: `ที่เพิ่มใหม่ (${customCount})` },
            { key: 'hidden', label: `ซ่อนชั่วคราว (${types.filter(t => t.isActive === false).length})` }
          ].map(tab => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterMode(tab.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                filterMode === tab.key
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Equipment Types Cards */}
      {loading ? (
        <div className="py-16 text-center text-gray-400">กำลังโหลดรายการประเภทอุปกรณ์และเช็คลิสต์...</div>
      ) : filteredTypes.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-dashed border-gray-300 text-gray-400 text-sm">
          ไม่พบประเภทอุปกรณ์ที่ตรงกับเงื่อนไขการค้นหา
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredTypes.map((t) => {
            const id = t._id || t.id
            const itemsList = Array.isArray(t.items) ? t.items : []
            const isExpanded = expandedIds.has(id)
            const shownItems = isExpanded ? itemsList : itemsList.slice(0, 3)
            const usedCount = usageCounts[t.name] || 0
            const isDaily = t.frequency === 'daily'

            return (
              <div
                key={id}
                className={`p-5 rounded-2xl border shadow-sm flex flex-col justify-between space-y-3 transition-all ${
                  t.isActive === false
                    ? 'bg-gray-50/70 border-gray-200 opacity-80'
                    : 'bg-white border-gray-200/80 hover:border-blue-200'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Badges */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h2 className="font-bold text-gray-900 text-sm sm:text-base">{t.name}</h2>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          t.isBuiltin
                            ? 'bg-slate-100 text-slate-700 border-slate-200'
                            : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                        }`}>
                          {t.isBuiltin ? 'มาตรฐาน' : 'เพิ่มเอง'}
                        </span>
                        {t.isActive === false && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-200 text-gray-700">
                            ซ่อนจากตัวเลือกใหม่
                          </span>
                        )}
                      </div>
                      {t.description && (
                        <p className="text-[11px] text-gray-500">{t.description}</p>
                      )}
                    </div>

                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
                      {usedCount > 0 ? `ใช้ในระบบ ${usedCount} เครื่อง` : 'ยังไม่มีเครื่องในทะเบียน'}
                    </span>
                  </div>

                  {/* Format Badges */}
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                    <span className={`px-2 py-0.5 rounded-lg border ${
                      isDaily
                        ? 'bg-sky-50 text-sky-700 border-sky-200'
                        : 'bg-blue-50 text-blue-700 border-blue-200'
                    }`}>
                      {isDaily ? 'ตรวจรายวัน → สรุปรายเดือน' : 'ตรวจรายเดือน'}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg border bg-emerald-50 text-emerald-700 border-emerald-200">
                      ตัวเลือก: {t.optionStyle === 'normal_abnormal' ? 'ปกติ / ผิดปกติ' : 'ผ่าน / ไม่ผ่าน'}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg border bg-gray-50 text-gray-700 border-gray-200">
                      {t.allowNa !== false ? 'มีปุ่ม N/A' : 'ไม่มี N/A'}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg border bg-gray-50 text-gray-700 border-gray-200">
                      {t.requirePhoto !== false ? 'ต้องแนบภาพถ่าย' : 'แนบภาพถ่ายเพิ่มเติมได้'}
                    </span>
                  </div>

                  {/* Checklist Preview */}
                  <div className="bg-gray-50/80 rounded-xl p-3 border border-gray-100 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-gray-600">
                      <span>หัวข้อตรวจเช็ค ({itemsList.length} ข้อ)</span>
                      {itemsList.length > 3 && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(id)}
                          className="text-blue-600 hover:underline font-bold"
                        >
                          {isExpanded ? 'ย่อรายการ' : `ดูครบทั้ง ${itemsList.length} ข้อ`}
                        </button>
                      )}
                    </div>
                    <ol className="space-y-1 text-xs text-gray-700">
                      {shownItems.map((line, i) => {
                        const photoReqFlags = Array.isArray(t.itemPhotoRequired) ? t.itemPhotoRequired : []
                        const itemNeedPhoto = typeof photoReqFlags[i] === 'boolean'
                          ? photoReqFlags[i]
                          : getDefaultItemRequirePhoto(line, t.requirePhoto !== false)
                        return (
                          <li key={i} className="flex items-start justify-between gap-2 leading-snug">
                            <div className="flex items-start gap-1.5 min-w-0">
                              <span className="font-mono text-[11px] font-bold text-gray-400 mt-0.5">{i + 1}.</span>
                              <span className="break-words">{line}</span>
                            </div>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md whitespace-nowrap flex-shrink-0 inline-flex items-center gap-1 ${
                                itemNeedPhoto
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200/70'
                                  : 'bg-slate-100 text-slate-500 border border-slate-200/70'
                              }`}
                            >
                              {itemNeedPhoto ? <Camera className="w-2.5 h-2.5" /> : <CameraOff className="w-2.5 h-2.5" />}
                              <span>{itemNeedPhoto ? 'แนบรูป' : 'ไม่แนบรูป'}</span>
                            </span>
                          </li>
                        )
                      })}
                    </ol>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 text-xs">
                  <button
                    type="button"
                    onClick={() => setModalTarget(t)}
                    className="btn-primary text-xs py-1.5 px-3.5 flex items-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" /> แก้ไขเช็คลิสต์ & รูปแบบ
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(t)}
                      className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 font-semibold flex items-center gap-1"
                      title={t.isActive === false ? 'เปิดแสดงในหน้าลงทะเบียน' : 'ซ่อนจากตัวเลือกลงทะเบียนใหม่'}
                    >
                      {t.isActive === false ? <Eye className="w-3.5 h-3.5 text-emerald-600" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{t.isActive === false ? 'เปิดใช้งาน' : 'ซ่อน'}</span>
                    </button>

                    {t.isBuiltin ? (
                      <button
                        type="button"
                        onClick={() => handleResetBuiltin(t)}
                        className="px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold flex items-center gap-1"
                        title="รีเซ็ตกลับเป็นเช็คลิสต์มาตรฐานเริ่มต้น"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> รีเซ็ต
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustom(t)}
                        disabled={usedCount > 0}
                        className={`px-2.5 py-1.5 rounded-lg border font-semibold flex items-center gap-1 ${
                          usedCount > 0
                            ? 'border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed'
                            : 'border-red-200 bg-red-50 hover:bg-red-100 text-red-700'
                        }`}
                        title={usedCount > 0 ? `ยังมีอุปกรณ์ใช้งานอยู่ ${usedCount} เครื่อง` : 'ลบประเภทอุปกรณ์นี้'}
                      >
                        <Trash2 className="w-3.5 h-3.5" /> ลบ
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {modalTarget && (
        <EquipmentTypeModal
          initialType={modalTarget === 'create' ? null : modalTarget}
          usageCount={modalTarget === 'create' ? 0 : (usageCounts[modalTarget.name] || 0)}
          defaultItemsPreset={defaultPreset}
          onClose={() => setModalTarget(null)}
          onSaved={() => {
            setModalTarget(null)
            loadTypes()
          }}
        />
      )}
    </div>
  )
}

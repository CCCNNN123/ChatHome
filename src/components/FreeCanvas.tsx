import { useEffect, useRef, useState } from 'react'
import { api } from '@/services/api'
import {
  Pen,
  Type as TextIcon,
  Image,
  Video,
  Trash2,
  Eraser,
  Move,
  Pencil,
  RotateCcw,
  Save,
  Palette,
  Circle,
  Square,
  X,
  GripVertical,
} from 'lucide-react'

// 元素类型定义
export type Element =
  | { id: string; type: 'text'; x: number; y: number; text: string; color: string; size: number; fontFamily?: string }
  | { id: string; type: 'image'; x: number; y: number; url: string; width: number; height: number }
  | { id: string; type: 'video'; x: number; y: number; url: string; width: number; height: number }
  | { id: string; type: 'drawing'; x: number; y: number; points: { x: number; y: number }[]; color: string; width: number }
  | { id: string; type: 'shape'; shape: 'circle' | 'rect'; x: number; y: number; width: number; height: number; stroke: string; fill?: string; strokeWidth: number }

interface FreeCanvasProps {
  initialElements: Element[]
  onSave: (elements: Element[]) => void
  editable: boolean
  ownerName: string
}

const COLORS = ['#000000', '#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#6b7280']
const BRUSH_SIZES = [1, 2, 3, 5, 8, 12]
const FONT_FAMILIES = ['sans-serif', 'serif', 'cursive', 'fantasy', 'monospace']

export function FreeCanvas({ initialElements, onSave, editable, ownerName }: FreeCanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null)
  const canvasWrapperRef = useRef<HTMLDivElement>(null)
  const [elements, setElements] = useState<Element[]>(initialElements || [])
  const [tool, setTool] = useState<'select' | 'text' | 'pen' | 'eraser' | 'image' | 'video' | 'circle' | 'rect'>('select')
  const [color, setColor] = useState('#3b82f6')
  const [brushSize, setBrushSize] = useState(3)
  const [fontSize, setFontSize] = useState(16)
  const [fontFamily, setFontFamily] = useState('sans-serif')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isDrawing, setIsDrawing] = useState(false)
  const [currentPoints, setCurrentPoints] = useState<{ x: number; y: number }[]>([])
  const [drawStartPos, setDrawStartPos] = useState<{ x: number; y: number } | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 })
  const [editingTextId, setEditingTextId] = useState<string | null>(null)
  const [hasChanges, setHasChanges] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toolTip, setToolTip] = useState(true)

  useEffect(() => {
    setElements(initialElements || [])
  }, [initialElements])

  // 每次元素变化时标记修改
  useEffect(() => {
    if (JSON.stringify(elements) !== JSON.stringify(initialElements)) {
      setHasChanges(true)
    }
  }, [elements, initialElements])

  const getCanvasPos = (clientX: number, clientY: number) => {
    const rect = canvasWrapperRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return { x: clientX - rect.left, y: clientY - rect.top }
  }

  const addId = () => `el_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (!editable) return
    const pos = getCanvasPos(e.clientX, e.clientY)

    // 检查是否点击到已选元素进行拖拽
    if (tool === 'select') {
      const clickedElement = [...elements].reverse().find((el) => isInsideElement(pos, el))
      if (clickedElement) {
        setSelectedId(clickedElement.id)
        setIsDragging(true)
        setDragOffset({ x: pos.x - clickedElement.x, y: pos.y - clickedElement.y })
        return
      } else {
        setSelectedId(null)
        return
      }
    }

    if (tool === 'text') {
      const newEl: Element = {
        id: addId(),
        type: 'text',
        x: pos.x,
        y: pos.y,
        text: '双击编辑文字',
        color,
        size: fontSize,
        fontFamily,
      }
      setElements([...elements, newEl])
      setSelectedId(newEl.id)
      setEditingTextId(newEl.id)
      return
    }

    if (tool === 'image') {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'image/*'
      input.onchange = async (ev: any) => {
        const file = ev.target.files?.[0]
        if (!file) return
        try {
          const res = await api.uploadProfileFile(file)
          const img = new Image()
          img.onload = () => {
            const w = Math.min(img.width, 300)
            const h = (img.height / img.width) * w
            const newEl: Element = {
              id: addId(),
              type: 'image',
              x: pos.x,
              y: pos.y,
              url: res.file_url,
              width: w,
              height: h,
            }
            setElements([...elements, newEl])
          }
          img.src = res.file_url.startsWith('http') ? res.file_url : `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'}${res.file_url}`
        } catch (err) {
          alert('图片上传失败')
        }
      }
      input.click()
      setTool('select')
      return
    }

    if (tool === 'video') {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'video/*'
      input.onchange = async (ev: any) => {
        const file = ev.target.files?.[0]
        if (!file) return
        try {
          const res = await api.uploadProfileFile(file)
          const newEl: Element = {
            id: addId(),
            type: 'video',
            x: pos.x,
            y: pos.y,
            url: res.file_url,
            width: 320,
            height: 240,
          }
          setElements([...elements, newEl])
        } catch (err) {
          alert('视频上传失败')
        }
      }
      input.click()
      setTool('select')
      return
    }

    if (tool === 'pen') {
      setIsDrawing(true)
      setCurrentPoints([pos])
      return
    }

    if (tool === 'eraser') {
      const eraserSize = 20
      const newElements = elements.filter((el) => {
        if (el.type === 'drawing') {
          return !el.points.some((p) => Math.abs(p.x + el.x - pos.x) < eraserSize && Math.abs(p.y + el.y - pos.y) < eraserSize)
        }
        return !isInsideElement(pos, el, 10)
      })
      if (newElements.length !== elements.length) {
        setElements(newElements)
      }
      return
    }

    if (tool === 'circle' || tool === 'rect') {
      setIsDrawing(true)
      setDrawStartPos(pos)
      return
    }
  }

  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    if (!editable) return
    const pos = getCanvasPos(e.clientX, e.clientY)

    if (isDragging && selectedId) {
      setElements((prev) =>
        prev.map((el) =>
          el.id === selectedId ? { ...el, x: pos.x - dragOffset.x, y: pos.y - dragOffset.y } : el
        )
      )
      return
    }

    if (isDrawing && tool === 'pen') {
      setCurrentPoints([...currentPoints, pos])
      return
    }

    if (isDrawing && (tool === 'circle' || tool === 'rect') && drawStartPos) {
      // 实时预览可以用临时 state，但这里保持简单
      return
    }
  }

  const handleCanvasMouseUp = (e: React.MouseEvent) => {
    if (!editable) return
    const pos = getCanvasPos(e.clientX, e.clientY)

    if (isDragging) {
      setIsDragging(false)
      return
    }

    if (isDrawing && tool === 'pen' && currentPoints.length > 1) {
      const newEl: Element = {
        id: addId(),
        type: 'drawing',
        x: 0,
        y: 0,
        points: currentPoints,
        color,
        width: brushSize,
      }
      setElements([...elements, newEl])
      setIsDrawing(false)
      setCurrentPoints([])
      return
    }

    if (isDrawing && (tool === 'circle' || tool === 'rect') && drawStartPos) {
      const x = Math.min(drawStartPos.x, pos.x)
      const y = Math.min(drawStartPos.y, pos.y)
      const width = Math.abs(pos.x - drawStartPos.x)
      const height = Math.abs(pos.y - drawStartPos.y)
      if (width > 5 && height > 5) {
        const newEl: Element = {
          id: addId(),
          type: 'shape',
          shape: tool === 'circle' ? 'circle' : 'rect',
          x,
          y,
          width,
          height,
          stroke: color,
          strokeWidth: brushSize,
        }
        setElements([...elements, newEl])
      }
      setIsDrawing(false)
      setDrawStartPos(null)
      return
    }

    setIsDrawing(false)
    setDrawStartPos(null)
  }

  const isInsideElement = (pos: { x: number; y: number }, el: Element, padding = 0) => {
    switch (el.type) {
      case 'text':
        return pos.x >= el.x - padding && pos.x <= el.x + 200 + padding && pos.y >= el.y - padding && pos.y <= el.y + 40 + padding
      case 'image':
      case 'video':
        return pos.x >= el.x - padding && pos.x <= el.x + el.width + padding && pos.y >= el.y - padding && pos.y <= el.y + el.height + padding
      case 'drawing':
        return el.points.some((p) => Math.abs(p.x + el.x - pos.x) < 10 + padding && Math.abs(p.y + el.y - pos.y) < 10 + padding)
      case 'shape':
        return pos.x >= el.x - padding && pos.x <= el.x + el.width + padding && pos.y >= el.y - padding && pos.y <= el.y + el.height + padding
      default:
        return false
    }
  }

  const handleDelete = () => {
    if (!selectedId) return
    setElements(elements.filter((e) => e.id !== selectedId))
    setSelectedId(null)
  }

  const handleClear = () => {
    if (confirm('确定清空所有内容吗？')) {
      setElements([])
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      onSave(elements)
      setHasChanges(false)
      alert('保存成功！')
    } catch (e) {
      alert('保存失败')
    } finally {
      setSaving(false)
    }
  }

  const handleTextChange = (id: string, text: string) => {
    setElements(elements.map((el) => (el.id === id && el.type === 'text' ? { ...el, text } : el)))
  }

  const API_BASE = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:8000'
  const getFullUrl = (url: string) =>
    url.startsWith('http') ? url : `${API_BASE}${url}`

  // 渲染单个元素
  const renderElement = (el: Element) => {
    const isSelected = selectedId === el.id && editable

    // 编辑文字
    if (el.type === 'text') {
      return (
        <div
          key={el.id}
          className={`absolute cursor-move select-none ${isSelected ? 'ring-2 ring-blue-400 rounded' : ''}`}
          style={{
            left: el.x,
            top: el.y,
            color: el.color,
            fontSize: el.size,
            fontFamily: el.fontFamily || 'sans-serif',
            whiteSpace: 'pre-wrap',
            maxWidth: 400,
          }}
          onMouseDown={(e) => {
            if (!editable) return
            e.stopPropagation()
            setSelectedId(el.id)
            setIsDragging(true)
            setDragOffset({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY })
          }}
          onDoubleClick={(e) => {
            if (!editable) return
            e.stopPropagation()
            setEditingTextId(el.id)
          }}
        >
          {editingTextId === el.id ? (
            <textarea
              defaultValue={el.text}
              autoFocus
              onBlur={(e) => {
                handleTextChange(el.id, e.target.value)
                setEditingTextId(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setEditingTextId(null)
                }
              }}
              style={{
                background: 'rgba(255,255,255,0.95)',
                border: '2px dashed #3b82f6',
                borderRadius: 4,
                padding: 4,
                color: el.color,
                fontSize: el.size,
                fontFamily: el.fontFamily || 'sans-serif',
                minWidth: 120,
                outline: 'none',
                resize: 'both',
              }}
            />
          ) : (
            <span>{el.text}</span>
          )}
        </div>
      )
    }

    if (el.type === 'image') {
      return (
        <img
          key={el.id}
          src={getFullUrl(el.url)}
          alt=""
          className={`absolute cursor-move select-none rounded-lg shadow ${isSelected ? 'ring-2 ring-blue-400' : ''}`}
          style={{ left: el.x, top: el.y, width: el.width, height: el.height, objectFit: 'cover' }}
          onMouseDown={(e) => {
            if (!editable) return
            e.stopPropagation()
            setSelectedId(el.id)
            setIsDragging(true)
            setDragOffset({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY })
          }}
        />
      )
    }

    if (el.type === 'video') {
      return (
        <video
          key={el.id}
          src={getFullUrl(el.url)}
          controls
          className={`absolute cursor-move select-none rounded-lg shadow ${isSelected ? 'ring-2 ring-blue-400' : ''}`}
          style={{ left: el.x, top: el.y, width: el.width, height: el.height }}
          onMouseDown={(e) => {
            if (!editable) return
            e.stopPropagation()
            setSelectedId(el.id)
            setIsDragging(true)
            setDragOffset({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY })
          }}
        />
      )
    }

    if (el.type === 'drawing') {
      const path = el.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x + el.x},${p.y + el.y}`).join(' ')
      return (
        <svg
          key={el.id}
          className="absolute top-0 left-0 pointer-events-none"
          style={{ width: '100%', height: '100%', zIndex: 1 }}
        >
          <path
            d={path}
            stroke={el.color}
            strokeWidth={el.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      )
    }

    if (el.type === 'shape') {
      return (
        <div
          key={el.id}
          className="absolute cursor-move select-none"
          style={{
            left: el.x,
            top: el.y,
            width: el.width,
            height: el.height,
          }}
          onMouseDown={(e) => {
            if (!editable) return
            e.stopPropagation()
            setSelectedId(el.id)
            setIsDragging(true)
            setDragOffset({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY })
          }}
        >
          {el.shape === 'circle' ? (
            <div
              className={`w-full h-full rounded-full ${isSelected ? 'ring-2 ring-blue-400' : ''}`}
              style={{
                border: `${el.strokeWidth}px solid ${el.stroke}`,
                background: el.fill || 'transparent',
              }}
            />
          ) : (
            <div
              className={`w-full h-full ${isSelected ? 'ring-2 ring-blue-400' : ''}`}
              style={{
                border: `${el.strokeWidth}px solid ${el.stroke}`,
                background: el.fill || 'transparent',
              }}
            />
          )}
        </div>
      )
    }

    return null
  }

  // 正在画的笔触预览
  const renderDrawingPreview = () => {
    if (!isDrawing || tool !== 'pen' || currentPoints.length === 0) return null
    const path = currentPoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')
    return (
      <svg className="absolute top-0 left-0 pointer-events-none" style={{ width: '100%', height: '100%' }}>
        <path d={path} stroke={color} strokeWidth={brushSize} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    )
  }

  return (
    <div className="w-full">
      {/* 工具栏 */}
      {editable && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-gray-200 bg-white/90 backdrop-blur p-3 shadow-sm">
          <div className="flex items-center gap-1 pr-3 border-r border-gray-200">
            <button
              onClick={() => setTool('select')}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${tool === 'select' ? 'bg-blue-500 text-white shadow' : 'text-gray-600 hover:bg-gray-100'}`}
              title="选择/拖动"
            >
              <Move className="h-4 w-4" />
            </button>
            <button
              onClick={() => setTool('pen')}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${tool === 'pen' ? 'bg-blue-500 text-white shadow' : 'text-gray-600 hover:bg-gray-100'}`}
              title="画笔"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              onClick={() => setTool('eraser')}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${tool === 'eraser' ? 'bg-red-500 text-white shadow' : 'text-gray-600 hover:bg-gray-100'}`}
              title="橡皮擦"
            >
              <Eraser className="h-4 w-4" />
            </button>
            <button
              onClick={() => setTool('text')}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${tool === 'text' ? 'bg-blue-500 text-white shadow' : 'text-gray-600 hover:bg-gray-100'}`}
              title="文字"
            >
              <TextIcon className="h-4 w-4" />
            </button>
            <button
              onClick={() => setTool('circle')}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${tool === 'circle' ? 'bg-blue-500 text-white shadow' : 'text-gray-600 hover:bg-gray-100'}`}
              title="圆形"
            >
              <Circle className="h-4 w-4" />
            </button>
            <button
              onClick={() => setTool('rect')}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${tool === 'rect' ? 'bg-blue-500 text-white shadow' : 'text-gray-600 hover:bg-gray-100'}`}
              title="矩形"
            >
              <Square className="h-4 w-4" />
            </button>
            <button
              onClick={() => setTool('image')}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${tool === 'image' ? 'bg-blue-500 text-white shadow' : 'text-gray-600 hover:bg-gray-100'}`}
              title="添加图片"
            >
              <Image className="h-4 w-4" />
            </button>
            <button
              onClick={() => setTool('video')}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${tool === 'video' ? 'bg-blue-500 text-white shadow' : 'text-gray-600 hover:bg-gray-100'}`}
              title="添加视频"
            >
              <Video className="h-4 w-4" />
            </button>
          </div>

          {/* 颜色 */}
          <div className="flex items-center gap-1 px-3 border-r border-gray-200">
            <Palette className="h-4 w-4 text-gray-500 mr-1" />
            {COLORS.map((c) => (
              <button
                key={c}
                onClick={() => setColor(c)}
                className={`h-6 w-6 rounded-full transition ${color === c ? 'ring-2 ring-offset-2 ring-gray-400 scale-110' : 'hover:scale-110'}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>

          {/* 画笔大小 */}
          {(tool === 'pen' || tool === 'eraser' || tool === 'circle' || tool === 'rect') && (
            <div className="flex items-center gap-1 px-3 border-r border-gray-200">
              {BRUSH_SIZES.map((s) => (
                <button
                  key={s}
                  onClick={() => setBrushSize(s)}
                  className={`h-7 w-7 rounded-lg flex items-center justify-center transition ${brushSize === s ? 'bg-gray-200 text-gray-900' : 'text-gray-500 hover:bg-gray-100'}`}
                  title={`画笔粗细 ${s}px`}
                >
                  <span
                    className="rounded-full bg-gray-600"
                    style={{ width: s + 2, height: s + 2 }}
                  />
                </button>
              ))}
            </div>
          )}

          {/* 文字大小/字体 */}
          {tool === 'text' && (
            <div className="flex items-center gap-2 px-3 border-r border-gray-200">
              <select
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 outline-none"
              >
                {[12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 60].map((s) => (
                  <option key={s} value={s}>{s}px</option>
                ))}
              </select>
              <select
                value={fontFamily}
                onChange={(e) => setFontFamily(e.target.value)}
                className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 outline-none"
              >
                {FONT_FAMILIES.map((f) => (
                  <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>
                ))}
              </select>
            </div>
          )}

          {/* 操作按钮 */}
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={handleDelete}
              disabled={!selectedId}
              className="flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Trash2 className="h-3.5 w-3.5" />
              删除
            </button>
            <button
              onClick={handleClear}
              className="flex h-8 items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-600 hover:bg-gray-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              清空
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex h-8 items-center gap-1 rounded-lg bg-gradient-to-r from-gray-700 to-gray-900 px-4 text-xs font-semibold text-white shadow hover:shadow-md"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? '保存中' : '保存'}
              {hasChanges && !saving && <span className="ml-1 h-1.5 w-1.5 rounded-full bg-green-400" />}
            </button>
          </div>
        </div>
      )}

      {/* 画布 */}
      <div
        ref={canvasWrapperRef}
        className="relative w-full min-h-[500px] rounded-2xl border-2 border-dashed border-gray-300 bg-gradient-to-br from-white to-gray-50 shadow-inner overflow-hidden"
        style={{
          backgroundImage:
            editable
              ? 'radial-gradient(circle, #d1d5db 1px, transparent 1px)'
              : 'radial-gradient(circle, #f1f5f9 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          cursor:
            tool === 'select'
              ? 'default'
              : tool === 'text'
              ? 'text'
              : tool === 'eraser'
              ? 'crosshair'
              : 'crosshair',
        }}
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={handleCanvasMouseUp}
        onMouseLeave={handleCanvasMouseUp}
      >
        {/* 提示 */}
        {editable && elements.length === 0 && toolTip && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white/90 px-8 py-6 text-center">
              <GripVertical className="h-8 w-8 text-gray-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-gray-700">{ownerName} 的自由画布</p>
              <p className="mt-1 text-xs text-gray-500">
                使用上方工具栏：写字 ✍️ · 画画 🖌️ · 图片 🖼️ · 视频 🎬
              </p>
              <button
                onClick={() => setToolTip(false)}
                className="mt-3 text-xs text-blue-500 hover:underline pointer-events-auto"
              >
                知道了
              </button>
            </div>
          </div>
        )}

        {/* 渲染所有元素 */}
        <div ref={canvasRef} className="relative h-full">
          {elements.map(renderElement)}
          {renderDrawingPreview()}
          {/* 正在绘制的形状 */}
          {isDrawing && (tool === 'circle' || tool === 'rect') && drawStartPos && (
            <div className="absolute top-0 left-0 pointer-events-none" style={{ width: '100%', height: '100%' }}>
              {(tool === 'circle' ? <div /> : <div />) && null}
            </div>
          )}
        </div>
      </div>

      {/* 操作提示 */}
      {editable && (
        <p className="mt-2 text-xs text-gray-400">
          💡 提示：点击元素选中后可拖动 · 双击文字可编辑 · 选中后可按 <X className="h-3 w-3 inline" /> 删除
        </p>
      )}
    </div>
  )
}

export default FreeCanvas

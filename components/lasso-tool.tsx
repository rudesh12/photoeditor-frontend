"use client"

import type React from "react"

import { useRef, useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Lasso, Move, HandIcon as HandStop, Trash2 } from "lucide-react"

interface LassoToolProps {
  imageUrl: string
  onSelectionComplete: (selectionData: {
    imageData: ImageData
    selectionPath: Path2D
    selectionArea: { x: number; y: number; width: number; height: number }
  }) => void
  className?: string
}

export function LassoTool({ imageUrl, onSelectionComplete, className = "" }: LassoToolProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [isDrawing, setIsDrawing] = useState(false)
  const [tool, setTool] = useState<"lasso" | "move">("lasso")
  const [path, setPath] = useState<Path2D | null>(null)
  const [points, setPoints] = useState<{ x: number; y: number }[]>([])
  const [selectionBounds, setSelectionBounds] = useState<{
    x: number
    y: number
    width: number
    height: number
  } | null>(null)
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null)
  const [imageLoaded, setImageLoaded] = useState(false)

  // Store original image dimensions
  const [imageDimensions, setImageDimensions] = useState({ width: 0, height: 0 })

  // Load the image
  useEffect(() => {
    if (!imageUrl || !canvasRef.current) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      // Set canvas dimensions to match image
      canvas.width = img.width
      canvas.height = img.height
      setImageDimensions({ width: img.width, height: img.height })

      // Draw image on canvas
      ctx.drawImage(img, 0, 0)
      setImageLoaded(true)
    }
    img.src = imageUrl

    return () => {
      // Clean up
      img.onload = null
    }
  }, [imageUrl])

  // Draw the current state
  useEffect(() => {
    if (!canvasRef.current || !imageLoaded) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    // Redraw the image
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0)

      // Draw the selection path if it exists
      if (path) {
        ctx.save()

        // Draw the selection outline
        ctx.strokeStyle = "#2563eb" // Blue
        ctx.lineWidth = 2
        ctx.stroke(path)

        // Draw a semi-transparent overlay for the selected area
        ctx.fillStyle = "rgba(37, 99, 235, 0.2)" // Light blue with transparency
        ctx.fill(path)

        ctx.restore()
      }
    }
    img.src = imageUrl
  }, [path, imageUrl, imageLoaded])

  // Handle mouse down
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return

    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height

    const x = (e.clientX - rect.left) * scaleX
    const y = (e.clientY - rect.top) * scaleY

    if (tool === "lasso") {
      // Start a new path
      const newPath = new Path2D()
      newPath.moveTo(x, y)
      setPath(newPath)
      setPoints([{ x, y }])
      setIsDrawing(true)
    } else if (tool === "move" && path && selectionBounds) {
      // Check if click is inside the selection
      const ctx = canvas.getContext("2d")
      if (ctx && ctx.isPointInPath(path, x, y)) {
        setDragStart({ x, y })
      }
    }
  }

  // Handle mouse move
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return

    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height

    const x = (e.clientX - rect.left) * scaleX
    const y = (e.clientY - rect.top) * scaleY

    if (tool === "lasso" && isDrawing && path) {
      // Continue the path
      path.lineTo(x, y)
      setPoints([...points, { x, y }])

      // Redraw
      const ctx = canvas.getContext("2d")
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height)

        // Redraw the image
        const img = new Image()
        img.crossOrigin = "anonymous"
        img.onload = () => {
          ctx.drawImage(img, 0, 0)

          // Draw the current path
          ctx.save()
          ctx.strokeStyle = "#2563eb"
          ctx.lineWidth = 2
          ctx.stroke(path)
          ctx.restore()
        }
        img.src = imageUrl
      }
    } else if (tool === "move" && dragStart && path && selectionBounds) {
      // Move the selection
      const dx = x - dragStart.x
      const dy = y - dragStart.y

      // Create a new path with the translated points
      const newPath = new Path2D()
      const translatedPoints = points.map((point) => ({
        x: point.x + dx,
        y: point.y + dy,
      }))

      newPath.moveTo(translatedPoints[0].x, translatedPoints[0].y)
      for (let i = 1; i < translatedPoints.length; i++) {
        newPath.lineTo(translatedPoints[i].x, translatedPoints[i].y)
      }
      newPath.closePath()

      setPath(newPath)
      setPoints(translatedPoints)
      setSelectionBounds({
        x: selectionBounds.x + dx,
        y: selectionBounds.y + dy,
        width: selectionBounds.width,
        height: selectionBounds.height,
      })
      setDragStart({ x, y })

      // Redraw
      const ctx = canvas.getContext("2d")
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height)

        // Redraw the image
        const img = new Image()
        img.crossOrigin = "anonymous"
        img.onload = () => {
          ctx.drawImage(img, 0, 0)

          // Draw the selection
          ctx.save()
          ctx.strokeStyle = "#2563eb"
          ctx.lineWidth = 2
          ctx.stroke(newPath)
          ctx.fillStyle = "rgba(37, 99, 235, 0.2)"
          ctx.fill(newPath)
          ctx.restore()
        }
        img.src = imageUrl
      }
    }
  }

  // Handle mouse up
  const handleMouseUp = () => {
    if (tool === "lasso" && isDrawing && path && points.length > 2) {
      // Close the path
      path.closePath()
      setIsDrawing(false)

      // Calculate selection bounds
      let minX = Number.POSITIVE_INFINITY,
        minY = Number.POSITIVE_INFINITY,
        maxX = 0,
        maxY = 0
      points.forEach((point) => {
        minX = Math.min(minX, point.x)
        minY = Math.min(minY, point.y)
        maxX = Math.max(maxX, point.x)
        maxY = Math.max(maxY, point.y)
      })

      const bounds = {
        x: minX,
        y: minY,
        width: maxX - minX,
        height: maxY - minY,
      }

      setSelectionBounds(bounds)

      // Switch to move tool automatically
      setTool("move")
    } else if (tool === "move") {
      setDragStart(null)
    }
  }

  // Complete selection and send data to parent
  const completeSelection = () => {
    if (!canvasRef.current || !path || !selectionBounds) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    // Get the image data for the selection
    const imageData = ctx.getImageData(
      selectionBounds.x,
      selectionBounds.y,
      selectionBounds.width,
      selectionBounds.height,
    )

    // Send the selection data to the parent
    onSelectionComplete({
      imageData,
      selectionPath: path,
      selectionArea: selectionBounds,
    })
  }

  // Clear the selection
  const clearSelection = () => {
    setPath(null)
    setPoints([])
    setSelectionBounds(null)
    setTool("lasso")
  }

  return (
    <div className={`flex flex-col ${className}`}>
      <div className="flex justify-between mb-2">
        <div className="flex space-x-2">
          <Button
            variant={tool === "lasso" ? "default" : "outline"}
            size="sm"
            onClick={() => setTool("lasso")}
            title="Lasso Selection Tool"
          >
            <Lasso className="h-4 w-4 mr-1" />
            Lasso
          </Button>
          <Button
            variant={tool === "move" ? "default" : "outline"}
            size="sm"
            onClick={() => setTool("move")}
            disabled={!path}
            title="Move Selection"
          >
            <Move className="h-4 w-4 mr-1" />
            Move
          </Button>
        </div>
        <div className="flex space-x-2">
          <Button variant="outline" size="sm" onClick={clearSelection} disabled={!path} title="Clear Selection">
            <Trash2 className="h-4 w-4 mr-1" />
            Clear
          </Button>
          <Button variant="default" size="sm" onClick={completeSelection} disabled={!path} title="Apply Selection">
            <HandStop className="h-4 w-4 mr-1" />
            Target Selection
          </Button>
        </div>
      </div>

      <div className="relative border rounded-md overflow-hidden bg-gray-100">
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className="max-w-full h-auto cursor-crosshair"
          style={{
            maxHeight: "400px",
            width: "100%",
            objectFit: "contain",
          }}
        />
        {!imageLoaded && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="animate-spin h-8 w-8 border-4 border-blue-500 rounded-full border-t-transparent"></div>
          </div>
        )}
      </div>

      {selectionBounds && (
        <div className="mt-2 text-sm">
          <div className="text-gray-500">
            Selection: {Math.round(selectionBounds.width)} × {Math.round(selectionBounds.height)}px
          </div>
          <div className="text-blue-600 text-xs mt-1">
            Note: The entire image will be processed, but effects will target this area.
          </div>
        </div>
      )}
    </div>
  )
}


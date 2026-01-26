"use client"

import type React from "react"

import { useState, useRef, useEffect } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Info, ChevronDown, Upload, Sparkles, Scissors } from "lucide-react"
import { LassoTool } from "@/components/lasso-tool"

// Define types for request history entries
interface RequestHistoryEntry {
  timestamp: string
  removeBackground: boolean
  backgroundColor: string
  backgroundPrompt: string
  width: string
  height: string
  enableRelighting: boolean
  enableExpand: boolean
  padding: string
  shadowMode: string
  textRemovalMode: string
  hdBackground: string
  hasLassoSelection: boolean
}

// Extend Window interface to include our custom property
declare global {
  interface Window {
    requestHistory?: RequestHistoryEntry[]
  }
}

// Define type for command objects
interface Command {
  action: string;
  color?: string;
  prompt?: string;
  value?: number | string | boolean;
  mode?: string;
  width?: number | string;
  height?: number | string;
  size?: string;
}

export default function PhotoEditor() {
  // Form state
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string>("")
  const [resultUrl, setResultUrl] = useState<string>("")
  const [isProcessing, setIsProcessing] = useState(false)
  const [imageStats, setImageStats] = useState<{
    input?: { width: number; height: number }
    output?: { width: number; height: number }
    requested?: { width: number; height: number }
  }>({})

  // Feature toggles
  const [removeBackground, setRemoveBackground] = useState(false)
  const [enableRelighting, setEnableRelighting] = useState(false)
  const [enableExpand, setEnableExpand] = useState(false)

  // Form values
  const [backgroundColor, setBackgroundColor] = useState("")
  const [backgroundPrompt, setBackgroundPrompt] = useState("")
  const [padding, setPadding] = useState("")
  const [shadowMode, setShadowMode] = useState("")
  const [textRemovalMode, setTextRemovalMode] = useState("")
  const [hdBackground, setHdBackground] = useState("")
  const [width, setWidth] = useState("")
  const [height, setHeight] = useState("")

  // Lasso tool state
  const [showLassoTool, setShowLassoTool] = useState(false)
  const [selectedArea, setSelectedArea] = useState<{
    imageData: ImageData
    selectionPath: Path2D
    selectionArea: { x: number; y: number; width: number; height: number }
  } | null>(null)
  const [selectedImageUrl, setSelectedImageUrl] = useState<string>("")

  const fileInputRef = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)

  // Add state for agent responses
  const [agentResponse, setAgentResponse] = useState<string>("")
  const [isAgentProcessing, setIsAgentProcessing] = useState(false)

  // Handle file selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0]
      setFile(selectedFile)

      // Create preview
      const fileUrl = URL.createObjectURL(selectedFile)
      setPreviewUrl(fileUrl)

      // Reset lasso selection when new file is uploaded
      setShowLassoTool(false)
      setSelectedArea(null)
      setSelectedImageUrl("")

      // Measure input image dimensions
      const img = new Image()
      img.onload = () => {
        setImageStats((prev) => ({
          ...prev,
          input: { width: img.width, height: img.height },
        }))

        // Auto-set output dimensions to match input
        setWidth(img.width.toString())
        setHeight(img.height.toString())
      }
      img.src = fileUrl
    }
  }

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) return

    setIsProcessing(true)

    try {
      const formData = new FormData()

      // Always use the whole image
      formData.append("file", file)

      // If we have a selected area, add it as metadata
      if (selectedArea && showLassoTool) {
        // Add selection coordinates as form data
        formData.append("selection_x", selectedArea.selectionArea.x.toString())
        formData.append("selection_y", selectedArea.selectionArea.y.toString())
        formData.append("selection_width", selectedArea.selectionArea.width.toString())
        formData.append("selection_height", selectedArea.selectionArea.height.toString())
        formData.append("use_selection", "true")
      }

      await processFormSubmission(formData)
    } catch (error) {
      console.error("Error processing image:", error)
      alert(`Error: ${error instanceof Error ? error.message : "Unknown error"}`)
      setIsProcessing(false)
    }
  }

  // Process form submission (extracted to avoid code duplication)
  const processFormSubmission = async (formData: FormData) => {
    // Add basic settings
    if (backgroundColor) formData.append("background_color", backgroundColor)
    if (backgroundPrompt) formData.append("background_prompt", backgroundPrompt)
    if (width) formData.append("width", width)
    if (height) formData.append("height", height)

    // Add feature toggles - only add remove_background if it's actually enabled
    if (removeBackground) {
      formData.append("remove_background", "true")
    }

    if (enableRelighting) formData.append("lighting_mode", "ai.auto")
    if (enableExpand) {
      formData.append("expand_mode", "ai.auto")
      // Ensure background removal is off when expand is on
      formData.delete("remove_background")
    }

    // Add advanced settings
    if (padding) formData.append("padding", padding)
    if (shadowMode) formData.append("shadow_mode", shadowMode)
    if (textRemovalMode) formData.append("text_removal_mode", textRemovalMode)
    if (hdBackground) formData.append("hd_background", hdBackground)

    // DEBUG LOGGING - Before API call
    console.log("=== IMAGE PROCESSING DEBUG ===")
    console.log("Current state before API call:", {
      removeBackground,
      backgroundColor,
      backgroundPrompt,
      width,
      height,
      enableRelighting,
      enableExpand,
      padding,
      shadowMode,
      textRemovalMode,
      hdBackground,
      hasLassoSelection: Boolean(selectedArea && showLassoTool),
    })

    // Track request history to detect alternating patterns
    if (typeof window !== "undefined") {
      if (!window.requestHistory) {
        // @ts-ignore - Adding custom property to window
        window.requestHistory = []
      }

      // @ts-ignore - Using custom property
      window.requestHistory.push({
        timestamp: new Date().toISOString(),
        removeBackground,
        backgroundColor,
        backgroundPrompt,
        width,
        height,
        enableRelighting,
        enableExpand,
        padding,
        shadowMode,
        textRemovalMode,
        hdBackground,
        hasLassoSelection: Boolean(selectedArea && showLassoTool),
      })

      // @ts-ignore - Using custom property
      console.log("Request history:", window.requestHistory)
    }

    // Convert FormData to object for debugging
    const formDataObj: Record<string, any> = {}
    formData.forEach((value, key) => {
      formDataObj[key] = value
    })
    console.log("FormData being sent:", formDataObj)

    // Store requested dimensions for comparison
    setImageStats((prev) => ({
      ...prev,
      requested: {
        width: Number.parseInt(width) || 0,
        height: Number.parseInt(height) || 0,
      },
    }))

    try {
      const response = await fetch("https://photoeditor-backend.onrender.com/process-image", {
        method: "POST",
        body: formData,
      })

      // DEBUG LOGGING - After receiving response
      console.log("Response received:", {
        status: response.status,
        type: response.headers.get("content-type"),
        url: response.url,
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(errorText)
      }

      const blob = await response.blob()
      const imageUrl = URL.createObjectURL(blob)
      setResultUrl(imageUrl)

      // Measure output image dimensions
      const outputImg = new Image()
      outputImg.onload = () => {
        setImageStats((prev) => ({
          ...prev,
          output: { width: outputImg.width, height: outputImg.height },
        }))
      }
      outputImg.src = imageUrl
    } catch (error) {
      throw error
    } finally {
      setIsProcessing(false)
    }
  }

  // Handle lasso selection complete
  const handleSelectionComplete = (selectionData: {
    imageData: ImageData
    selectionPath: Path2D
    selectionArea: { x: number; y: number; width: number; height: number }
  }) => {
    setSelectedArea(selectionData)

    // Create a preview of the selected area
    const canvas = document.createElement("canvas")
    canvas.width = selectionData.selectionArea.width
    canvas.height = selectionData.selectionArea.height
    const ctx = canvas.getContext("2d")
    if (ctx) {
      ctx.putImageData(selectionData.imageData, 0, 0)
      setSelectedImageUrl(canvas.toDataURL())
    }
  }

  // Add agent form handler
  const handleAgentSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const formElement = e.target as HTMLFormElement
    const formData = new FormData(formElement)

    setIsAgentProcessing(true)
    setAgentResponse(
      '<div class="flex items-center gap-2"><div class="animate-spin h-4 w-4 border-2 border-blue-500 rounded-full border-t-transparent"></div><span>Processing request...</span></div>',
    )

    try {
      const response = await fetch("https://photoeditor-backend.onrender.com/chat-cohere", {
        method: "POST",
        body: formData,
      })

      const data = await response.json()

      // Handle multiple commands (new format)
      if (data.commands && Array.isArray(data.commands) && data.commands.length > 0) {
        // Process each command in the array
        data.commands.forEach((command: Command) => {
          applyCommand(command)
        })

        setAgentResponse(
          '<div class="flex items-center gap-2 text-green-600"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" class="h-5 w-5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg><span>Multiple actions performed:</span></div><div class="mt-2">' +
          data.answer +
          "</div>",
        )

        // Submit the main form to process the image
        setTimeout(() => {
          formRef.current?.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }))
        }, 100)
      }
      // Handle single command (old format)
      else if (data.command && data.command.action !== "none") {
        applyCommand(data.command)

        setAgentResponse(
          '<div class="flex items-center gap-2 text-green-600"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" class="h-5 w-5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg><span>Action performed:</span></div><div class="mt-2">' +
          data.answer +
          "</div>",
        )

        // Submit the main form to process the image
        setTimeout(() => {
          formRef.current?.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }))
        }, 100)
      } else {
        setAgentResponse('<div class="mt-2">' + data.answer + "</div>")
      }
    } catch (err) {
      console.error(err)
      const errorMessage = err instanceof Error ? err.message : "Unknown error"
      // Check if it's a backend/API error
      if (errorMessage.includes("Generate API") || errorMessage.includes("status_code: 404")) {
        setAgentResponse(`<div class="text-red-500">The AI agent is currently unavailable. Please try again later or use the manual controls.</div>`)
      } else {
        setAgentResponse(`<div class="text-red-500">Error: ${errorMessage}</div>`)
      }
    } finally {
      setIsAgentProcessing(false)
    }
  }

  // Helper function to apply a single command
  const applyCommand = (command: Command) => {
    switch (command.action) {
      case "set_background":
        if (command.color) setBackgroundColor(command.color);
        if (command.prompt) setBackgroundPrompt(command.prompt);
        break;
      case "remove_background":
        setRemoveBackground(true);
        break;
      case "set_padding":
        if (command.value !== undefined) setPadding(command.value.toString());
        break;
      case "set_shadow":
        if (command.mode) setShadowMode(command.mode);
        break;
      case "set_lighting":
        setEnableRelighting(true);
        break;
      case "remove_text":
        if (command.mode) setTextRemovalMode(command.mode);
        break;
      case "expand_image":
        setEnableExpand(true);
        // Expand mode requires background removal to be off
        setRemoveBackground(false);
        break;
      case "set_dimensions":
      case "set_output_size": // Support both naming conventions
        if (command.width !== undefined) setWidth(command.width.toString());
        if (command.height !== undefined) setHeight(command.height.toString());
        // Add support for "size" parameter in format "WIDTHxHEIGHT"
        if (command.size && typeof command.size === "string") {
          const [sizeWidth, sizeHeight] = command.size.split("x");
          if (sizeWidth) setWidth(sizeWidth);
          if (sizeHeight) setHeight(sizeHeight);
        }
        break;
      case "set_hd_background":
        if (command.value !== undefined) {
          // Ensure the value is properly converted to string, handling boolean values too
          const hdValue = typeof command.value === 'boolean'
            ? command.value.toString()
            : command.value.toString();
          setHdBackground(hdValue);
        }
        break;
      case "toggle_background_remove":
        setRemoveBackground(!removeBackground);
        break;
      case "use_lasso_tool":
        setShowLassoTool(true);
        break;
    }
  }

  // Handle feature toggle conflicts
  useEffect(() => {
    // Expand mode requires background removal to be off
    if (enableExpand && removeBackground) {
      setRemoveBackground(false)
    }
  }, [enableExpand, removeBackground])

  return (
    <div className="container mx-auto py-8 px-4">
      <h1 className="text-3xl font-bold text-center mb-8">PixelPro</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Left column: Editor controls */}
        <div>
          <form id="imageForm" ref={formRef} onSubmit={handleSubmit} className="space-y-6">
            {/* Image upload section */}
            <Card>
              <CardContent className="pt-6">
                <div
                  className="flex flex-col items-center justify-center border-2 border-dashed border-gray-300 rounded-lg p-6 cursor-pointer hover:bg-gray-50 transition-colors"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg, image/png"
                    onChange={handleFileChange}
                    className="hidden"
                    required
                  />
                  <Upload className="h-10 w-10 text-gray-400 mb-2" />
                  <p className="text-sm text-gray-500">{file ? file.name : "Click to upload an image (JPEG or PNG)"}</p>
                  {previewUrl && (
                    <div className="mt-4 relative w-full max-w-xs">
                      <img
                        src={previewUrl || "/placeholder.svg"}
                        alt="Preview"
                        className="w-full h-auto rounded-md shadow-sm"
                      />
                      {imageStats.input && (
                        <div className="text-xs text-gray-500 mt-1 text-center">
                          {imageStats.input.width} × {imageStats.input.height}px
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Lasso tool toggle */}
                {previewUrl && (
                  <div className="mt-4 flex justify-center">
                    <Button
                      type="button"
                      variant={showLassoTool ? "default" : "outline"}
                      onClick={() => setShowLassoTool(!showLassoTool)}
                      className="flex items-center gap-2"
                    >
                      <Scissors className="h-4 w-4" />
                      {showLassoTool ? "Hide Lasso Tool" : "Use Lasso Tool"}
                    </Button>
                  </div>
                )}

                {/* Lasso tool */}
                {showLassoTool && previewUrl && (
                  <div className="mt-4">
                    <LassoTool imageUrl={previewUrl} onSelectionComplete={handleSelectionComplete} />

                    {selectedImageUrl && (
                      <div className="mt-4 flex flex-col items-center">
                        <h3 className="text-sm font-medium mb-2">Selected Area</h3>
                        <img
                          src={selectedImageUrl || "/placeholder.svg"}
                          alt="Selected area"
                          className="max-w-[200px] max-h-[200px] border rounded-md"
                        />
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Tabs for organizing features */}
            <Tabs defaultValue="basic" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="basic">Basic Settings</TabsTrigger>
                <TabsTrigger value="advanced">Advanced Editing</TabsTrigger>
              </TabsList>

              {/* Basic Settings Tab */}
              <TabsContent value="basic" className="space-y-4 mt-4">
                <Card>
                  <CardContent className="pt-6 space-y-4">
                    {/* Output Dimensions */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="dimensions">Output Dimensions</Label>
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger>
                              <Info className="h-4 w-4 text-gray-400" />
                            </TooltipTrigger>
                            <TooltipContent>
                              <p className="max-w-xs">Set the desired output dimensions in pixels.</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </div>
                      <div className="flex gap-2">
                        <div className="flex-1">
                          <Input
                            id="width"
                            type="number"
                            placeholder="Width"
                            value={width}
                            onChange={(e) => setWidth(e.target.value)}
                          />
                        </div>
                        <span className="flex items-center">×</span>
                        <div className="flex-1">
                          <Input
                            id="height"
                            type="number"
                            placeholder="Height"
                            value={height}
                            onChange={(e) => setHeight(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Background Options */}
                    <div className="space-y-2">
                      <Label htmlFor="backgroundColor">Background Color (Hex)</Label>
                      <Input
                        id="backgroundColor"
                        placeholder="e.g., FFFFFF"
                        value={backgroundColor}
                        onChange={(e) => setBackgroundColor(e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="backgroundPrompt">Background Prompt</Label>
                      <Input
                        id="backgroundPrompt"
                        placeholder="Describe a background to generate"
                        value={backgroundPrompt}
                        onChange={(e) => setBackgroundPrompt(e.target.value)}
                      />
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Advanced Editing Tab */}
              <TabsContent value="advanced" className="space-y-4 mt-4">
                <Card>
                  <CardContent className="pt-6 space-y-4">
                    {/* Feature Toggles */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label htmlFor="removeBackground">Background Removal</Label>
                          <p className="text-sm text-gray-500">Remove the image background</p>
                        </div>
                        <Switch
                          id="removeBackground"
                          checked={removeBackground}
                          onCheckedChange={setRemoveBackground}
                          disabled={enableExpand}
                        />
                      </div>

                      {enableExpand && removeBackground && (
                        <div className="text-amber-600 text-sm bg-amber-50 p-2 rounded-md">
                          Background removal is disabled when Expand is enabled.
                        </div>
                      )}

                      <Separator />

                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label htmlFor="enableRelighting">AI Relighting</Label>
                          <p className="text-sm text-gray-500">Automatically adjust lighting (ai.auto)</p>
                        </div>
                        <Switch
                          id="enableRelighting"
                          checked={enableRelighting}
                          onCheckedChange={setEnableRelighting}
                        />
                      </div>

                      <Separator />

                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label htmlFor="enableExpand">AI Expand</Label>
                          <p className="text-sm text-gray-500">Uncrop the image (ai.auto)</p>
                        </div>
                        <Switch id="enableExpand" checked={enableExpand} onCheckedChange={setEnableExpand} />
                      </div>
                    </div>

                    {/* Additional Options */}
                    <Collapsible className="w-full">
                      <CollapsibleTrigger className="flex items-center justify-between w-full py-2">
                        <span className="font-medium">Additional Options</span>
                        <ChevronDown className="h-4 w-4" />
                      </CollapsibleTrigger>
                      <CollapsibleContent className="space-y-4 pt-4">
                        <div className="space-y-2">
                          <Label htmlFor="padding">Padding (0-1)</Label>
                          <Input
                            id="padding"
                            placeholder="e.g., 0.1"
                            value={padding}
                            onChange={(e) => setPadding(e.target.value)}
                          />
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="shadowMode">Shadow Mode</Label>
                          <Select value={shadowMode} onValueChange={setShadowMode}>
                            <SelectTrigger>
                              <SelectValue placeholder="Select shadow mode" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">None</SelectItem>
                              <SelectItem value="ai.soft">AI Soft</SelectItem>
                              <SelectItem value="ai.hard">AI Hard</SelectItem>
                              <SelectItem value="ai.floating">AI Floating</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="textRemovalMode">Text Removal</Label>
                          <Select value={textRemovalMode} onValueChange={setTextRemovalMode}>
                            <SelectTrigger>
                              <SelectValue placeholder="Select text removal mode" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">None</SelectItem>
                              <SelectItem value="ai.artificial">Artificial</SelectItem>
                              <SelectItem value="ai.natural">Natural</SelectItem>
                              <SelectItem value="ai.all">All</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="hdBackground">HD Background Removal</Label>
                          <Select value={hdBackground} onValueChange={setHdBackground}>
                            <SelectTrigger>
                              <SelectValue placeholder="Select option" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="default">Default</SelectItem>
                              <SelectItem value="true">Enable</SelectItem>
                              <SelectItem value="false">Disable</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </CollapsibleContent>
                    </Collapsible>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>

            <Button type="submit" className="w-full" disabled={!file || isProcessing}>
              {isProcessing ? "Processing..." : "Process Image"}
            </Button>
          </form>
        </div>

        {/* Right column: Result preview */}
        <div>
          {/* Agent Chat Section */}
          <Card>
            <CardContent className="pt-6">
              <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-5 w-5 text-blue-500"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 16v-4" />
                  <path d="M12 8h.01" />
                </svg>
                Ask the Agent
              </h2>
              <p className="text-sm text-gray-500 mb-4">
                The agent can help you edit images and perform actions automatically
              </p>
              <form id="cohereForm" onSubmit={handleAgentSubmit} className="flex gap-2">
                <Input
                  id="agentQuery"
                  name="query"
                  placeholder="E.g., 'Remove the background and add a blue gradient'"
                  className="flex-1"
                />
                <Button type="submit" disabled={isAgentProcessing}>
                  {isAgentProcessing ? "Sending..." : "Send"}
                </Button>
              </form>
              <div
                className="mt-4 p-4 bg-gray-50 rounded-md min-h-[60px]"
                dangerouslySetInnerHTML={{ __html: agentResponse }}
              />
            </CardContent>
          </Card>

          {/* Processed Result */}
          <Card className="mt-6">
            <CardContent className="pt-6 flex flex-col">
              <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-blue-500" />
                Processed Result
              </h2>

              <div className="flex-1 flex flex-col items-center justify-center border rounded-lg p-4 bg-gray-50 min-h-[400px]">
                {resultUrl ? (
                  <div className="w-full flex flex-col items-center">
                    <img
                      src={resultUrl || "/placeholder.svg"}
                      alt="Processed result"
                      className="max-w-full max-h-[400px] object-contain rounded-md shadow-md"
                    />
                    {imageStats.output && (
                      <div className="mt-4 text-sm">
                        <div className="flex flex-wrap gap-2 justify-center">
                          <span className="bg-gray-100 px-2 py-1 rounded-md">
                            Input: {imageStats.input?.width} × {imageStats.input?.height}px
                          </span>
                          <span className="bg-gray-100 px-2 py-1 rounded-md">
                            Output: {imageStats.output.width} × {imageStats.output.height}px
                          </span>
                        </div>

                        {imageStats.requested &&
                          imageStats.output &&
                          (imageStats.requested.width !== imageStats.output.width ||
                            imageStats.requested.height !== imageStats.output.height) && (
                            <div className="mt-2 text-amber-600 text-center max-w-md">
                              <p>
                                Note: Requested dimensions ({imageStats.requested.width} × {imageStats.requested.height}
                                px) differ from actual output. This may occur due to proportional expansion constraints.
                              </p>
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center text-gray-500">
                    <p>Processed image will appear here</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}


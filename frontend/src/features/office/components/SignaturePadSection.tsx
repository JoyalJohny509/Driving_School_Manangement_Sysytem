import { useRef } from 'react'
import SignatureCanvas from 'react-signature-canvas'
import { Check, Eraser, RotateCcw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

interface SignaturePadSectionProps {
  value: string | null
  onChange: (dataUrl: string | null) => void
  error?: string
}

export function SignaturePadSection({
  value,
  onChange,
  error,
}: SignaturePadSectionProps) {
  const sigRef = useRef<SignatureCanvas | null>(null)

  const handleCapture = () => {
    const pad = sigRef.current
    if (!pad || pad.isEmpty()) {
      onChange(null)
      return
    }
    const dataUrl = pad.toDataURL('image/png')
    onChange(dataUrl)
  }

  const handleClear = () => {
    sigRef.current?.clear()
  }

  const handleReset = () => {
    sigRef.current?.clear()
    onChange(null)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold">Learner Digital Signature</h4>
          <p className="text-xs text-muted-foreground">
            Sign using mouse or touchscreen, then capture to preview.
          </p>
        </div>
        {value ? (
          <Badge variant="success" className="gap-1">
            <Check className="size-3" />
            Signature Captured
          </Badge>
        ) : (
          <Badge variant="outline">Not Signed</Badge>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border bg-white">
        <SignatureCanvas
          ref={sigRef}
          penColor="#0f172a"
          onEnd={handleCapture}
          canvasProps={{
            className: 'h-36 w-full cursor-crosshair touch-none',
          }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleClear}
          >
            <Eraser className="size-3.5" />
            Clear Canvas
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleReset}
          >
            <RotateCcw className="size-3.5" />
            Reset
          </Button>
        </div>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={handleCapture}
        >
          <Check className="size-3.5" />
          Capture Signature
        </Button>
      </div>

      {value && (
        <div className="rounded-lg border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            Captured Signature Preview (ready for submission):
          </p>
          <img
            src={value}
            alt="Learner digital signature preview"
            className="h-16 rounded border bg-white px-3 py-1 object-contain"
          />
        </div>
      )}

      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}


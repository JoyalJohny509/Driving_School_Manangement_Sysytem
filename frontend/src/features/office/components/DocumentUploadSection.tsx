import { useRef, useState } from 'react'
import { FileCheck2, Trash2, Upload } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { DocumentType, EnrollmentDocument } from '../enrollmentTypes'

interface DocumentSlotConfig {
  type: DocumentType
  label: string
  accept: string
  allowedMimeTypes: string[]
  hint: string
}

const DOCUMENT_SLOTS: DocumentSlotConfig[] = [
  {
    type: 'id_proof',
    label: 'ID Proof',
    accept: '.pdf,.jpg,.jpeg,.png,.webp',
    allowedMimeTypes: [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
    ],
    hint: 'Aadhaar, Passport, or PAN (PDF/JPG/PNG, max 5 MB)',
  },
  {
    type: 'address_proof',
    label: 'Address Proof',
    accept: '.pdf,.jpg,.jpeg,.png,.webp',
    allowedMimeTypes: [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
    ],
    hint: 'Utility bill, Rental agreement, or Voter ID (max 5 MB)',
  },
  {
    type: 'learner_photo',
    label: 'Learner Photograph',
    accept: '.jpg,.jpeg,.png,.webp',
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    hint: 'Passport-size photo (JPG/PNG/WebP, max 5 MB)',
  },
]

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

interface DocumentUploadSectionProps {
  documents: EnrollmentDocument[]
  onChange: (docs: EnrollmentDocument[]) => void
}

export function DocumentUploadSection({
  documents,
  onChange,
}: DocumentUploadSectionProps) {
  const [slotErrors, setSlotErrors] = useState<
    Partial<Record<DocumentType, string>>
  >({})
  const inputRefs = useRef<Partial<Record<DocumentType, HTMLInputElement | null>>>(
    {}
  )

  const handleFileSelect = (slot: DocumentSlotConfig, file?: File) => {
    if (!file) return

    if (!slot.allowedMimeTypes.includes(file.type)) {
      setSlotErrors((prev) => ({
        ...prev,
        [slot.type]: `Invalid file type (${file.type || 'unknown'}). Allowed: ${slot.accept}`,
      }))
      return
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setSlotErrors((prev) => ({
        ...prev,
        [slot.type]: `File size (${formatBytes(file.size)}) exceeds the 5 MB limit.`,
      }))
      return
    }

    setSlotErrors((prev) => ({ ...prev, [slot.type]: undefined }))

    const nextDoc: EnrollmentDocument = {
      id: `DOC-${Date.now()}-${slot.type}`,
      type: slot.type,
      label: slot.label,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type,
      status: 'uploaded',
      uploadedAt: new Date().toISOString(),
    }

    const withoutSameType = documents.filter((d) => d.type !== slot.type)
    onChange([...withoutSameType, nextDoc])
  }

  const handleRemove = (type: DocumentType) => {
    onChange(documents.filter((d) => d.type !== type))
    const input = inputRefs.current[type]
    if (input) input.value = ''
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-sm font-semibold">Document Management</h4>
          <p className="text-xs text-muted-foreground">
            Upload ID proof, address proof, and learner photograph.
          </p>
        </div>
        <Badge variant="outline">
          {documents.length} / {DOCUMENT_SLOTS.length} uploaded
        </Badge>
      </div>

      <div className="grid gap-3">
        {DOCUMENT_SLOTS.map((slot) => {
          const uploaded = documents.find((d) => d.type === slot.type)
          const error = slotErrors[slot.type]

          return (
            <div
              key={slot.type}
              className="rounded-lg border bg-card p-3 transition-colors"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{slot.label}</span>
                    {uploaded ? (
                      <Badge variant="success" className="gap-1">
                        <FileCheck2 className="size-3" />
                        Uploaded
                      </Badge>
                    ) : (
                      <Badge variant="outline">Missing</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{slot.hint}</p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    ref={(el) => {
                      inputRefs.current[slot.type] = el
                    }}
                    type="file"
                    accept={slot.accept}
                    className="hidden"
                    onChange={(e) =>
                      handleFileSelect(slot, e.target.files?.[0])
                    }
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => inputRefs.current[slot.type]?.click()}
                  >
                    <Upload className="size-3.5" />
                    {uploaded ? 'Replace' : 'Upload'}
                  </Button>
                  {uploaded && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8 text-destructive hover:text-destructive"
                      onClick={() => handleRemove(slot.type)}
                      aria-label={`Remove ${slot.label}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              </div>

              {uploaded && (
                <p className="mt-2 truncate rounded bg-muted/60 px-2.5 py-1 text-xs text-foreground">
                  {uploaded.fileName} ({formatBytes(uploaded.fileSize)})
                </p>
              )}

              {error && (
                <p className="mt-1.5 text-xs text-destructive">{error}</p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}


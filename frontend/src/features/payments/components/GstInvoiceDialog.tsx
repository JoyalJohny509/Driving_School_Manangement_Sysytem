import { useState } from 'react'
import { Printer } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import {
  calculateGstBreakdown,
  DEMO_GST_CONFIG,
} from '../config/gstConfig'
import type { PaymentTransaction } from '../types'

interface GstInvoiceDialogProps {
  transaction: PaymentTransaction | null
  onOpenChange: (open: boolean) => void
}

export function GstInvoiceDialog({
  transaction,
  onOpenChange,
}: GstInvoiceDialogProps) {
  const [gstRate, setGstRate] = useState<number>(
    DEMO_GST_CONFIG.defaultGstRatePercent
  )

  if (!transaction) return null

  const safeRate = Number.isFinite(gstRate) && gstRate >= 0 ? gstRate : 0
  const breakdown = calculateGstBreakdown(transaction.schoolFeeAmount, safeRate)
  const halfRate = safeRate / 2

  return (
    <Dialog open={Boolean(transaction)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl print:max-w-none print:border-0 print:shadow-none">
        <DialogHeader className="print:hidden">
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle>GST Tax Invoice</DialogTitle>
            <Badge variant="warning">Demo Config · Configurable Tax</Badge>
          </div>
          <DialogDescription>
            Preview invoice breakdown and print or save as PDF.
          </DialogDescription>
        </DialogHeader>

        {/* Configurable Tax Rate Control (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 px-3.5 py-2.5 text-xs print:hidden">
          <span className="text-muted-foreground">
            Demo GSTIN &amp; rate are configurable for statutory compliance:
          </span>
          <div className="flex items-center gap-2">
            <Label htmlFor="inv-gst-rate" className="text-xs">
              GST Rate (%)
            </Label>
            <Input
              id="inv-gst-rate"
              type="number"
              min={0}
              max={28}
              value={gstRate}
              onChange={(e) => setGstRate(Number(e.target.value))}
              className="h-7 w-20 text-xs"
            />
          </div>
        </div>

        {/* Printable Invoice Body */}
        <div className="space-y-5 rounded-lg border bg-card p-5 text-sm">
          {/* Header */}
          <div className="flex flex-col justify-between gap-4 sm:flex-row">
            <div className="space-y-1">
              <h3 className="text-base font-bold">
                {DEMO_GST_CONFIG.schoolName}
              </h3>
              <p className="text-xs text-muted-foreground">
                {DEMO_GST_CONFIG.schoolAddress}
              </p>
              <p className="text-xs text-muted-foreground">
                Phone: {DEMO_GST_CONFIG.schoolPhone}
              </p>
              <p className="font-mono text-xs">
                GSTIN: {DEMO_GST_CONFIG.gstin} (Demo)
              </p>
            </div>

            <div className="space-y-1 sm:text-right">
              <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                Tax Invoice
              </p>
              <p className="font-mono text-base font-bold">
                {transaction.invoiceNumber}
              </p>
              <p className="text-xs text-muted-foreground">
                Date: {transaction.paymentDate}
              </p>
              <p className="text-xs text-muted-foreground">
                Installment #{transaction.installmentNumber}
              </p>
            </div>
          </div>

          <Separator />

          {/* Bill To */}
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div>
              <p className="font-semibold text-muted-foreground uppercase">
                Billed To
              </p>
              <p className="mt-1 text-sm font-semibold">
                {transaction.learnerName}
              </p>
              <p className="text-muted-foreground">
                Learner ID: {transaction.learnerId} · {transaction.learnerPhone}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="font-semibold text-muted-foreground uppercase">
                Payment Details
              </p>
              <p className="mt-1 uppercase">
                Mode: {transaction.paymentMode.replace('_', ' ')}
              </p>
              <p className="font-mono text-muted-foreground">
                Ref: {transaction.transactionRef}
              </p>
            </div>
          </div>

          {/* Line Items */}
          <div className="overflow-hidden rounded-md border">
            <table className="w-full text-xs">
              <thead className="bg-muted/60 text-left">
                <tr>
                  <th className="p-2.5 font-semibold">Description</th>
                  <th className="p-2.5 font-semibold">SAC</th>
                  <th className="p-2.5 text-right font-semibold">
                    Taxable (₹)
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t">
                  <td className="p-2.5">
                    <p className="font-medium">
                      School Service Fee — {transaction.courseName}
                    </p>
                    <p className="text-muted-foreground">
                      Category: {transaction.category.replace('_', ' ')} ·
                      Enrollment {transaction.enrollmentId} (#
                      {transaction.installmentNumber})
                    </p>
                  </td>
                  <td className="p-2.5 font-mono">{DEMO_GST_CONFIG.sacCode}</td>
                  <td className="p-2.5 text-right">
                    ₹{breakdown.taxableAmount.toLocaleString('en-IN')}
                  </td>
                </tr>
                {transaction.govtFeeAmount > 0 && (
                  <tr className="border-t bg-muted/20">
                    <td className="p-2.5">
                      <p className="font-medium">
                        Government / RTO Statutory Fee (Pass-through, No GST)
                      </p>
                      <p className="text-muted-foreground">
                        Listed separately from school service charges
                      </p>
                    </td>
                    <td className="p-2.5 font-mono">—</td>
                    <td className="p-2.5 text-right">
                      ₹{transaction.govtFeeAmount.toLocaleString('en-IN')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Tax Breakdown */}
          <div className="ml-auto max-w-xs space-y-1.5 text-xs">
            <div className="flex justify-between text-muted-foreground">
              <span>School Taxable Value</span>
              <span>₹{breakdown.taxableAmount.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>CGST ({halfRate}%)</span>
              <span>₹{breakdown.cgstAmount.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>SGST ({halfRate}%)</span>
              <span>₹{breakdown.sgstAmount.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>School Service Total (incl. GST)</span>
              <span>₹{transaction.schoolFeeAmount.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Govt / RTO Statutory Fee (0% GST)</span>
              <span>₹{transaction.govtFeeAmount.toLocaleString('en-IN')}</span>
            </div>
            <Separator />
            <div className="flex justify-between text-sm font-bold">
              <span>Invoice Total</span>
              <span>₹{transaction.amount.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <p className="text-[11px] text-muted-foreground">
            Computer-generated invoice (Demo Data). Configure actual GSTIN and
            tax slab before production billing.
          </p>
        </div>

        <DialogFooter className="print:hidden">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="size-4" />
            Print / Save PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}


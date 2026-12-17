import { useEffect, useRef, useState, type DragEvent } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Check,
  CheckCircle2,
  CloudDownload,
  FileJson2,
  HardDrive,
  History,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
  WalletCards,
} from 'lucide-react'
import Card from '@/components/common/Card'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import Modal from '@/features/wallet/Modal'
import {
  createAppBackup,
  inspectAppBackup,
  restoreAppBackup,
  type AppBackupSummary,
} from '@/lib/appBackup'
import { formatVietnamDateTime, vietnamIsoDate } from '@/lib/vietnamTime'

const LAST_BACKUP_KEY = 'vi-may-last-backup-at'
const MAX_BACKUP_SIZE = 10 * 1024 * 1024
const BACKUP_ITEMS = [
  'Lịch làm và ca làm',
  'Tài khoản và số dư',
  'Thu nhập',
  'Chi tiêu',
  'Danh mục',
  'Lịch sử giao dịch',
]

type SelectedBackup = {
  name: string
  size: number
  serialized: string
  summary: AppBackupSummary
}

const dateTime = (value: string) => formatVietnamDateTime(value)

const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`

export default function BackupRestorePage() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [lastBackup, setLastBackup] = useState<string | null>(null)
  const [selected, setSelected] = useState<SelectedBackup | null>(null)
  const [reading, setReading] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => setLastBackup(localStorage.getItem(LAST_BACKUP_KEY)), [])

  const downloadBackup = async () => {
    setError(null)
    setSuccess(null)
    setDownloading(true)
    try {
      const serialized = await createAppBackup()
      const now = new Date()
      const url = URL.createObjectURL(new Blob([serialized], { type: 'application/json' }))
      const download = document.createElement('a')
      download.href = url
      download.download = `vi-may-backup-${vietnamIsoDate(now)}.json`
      document.body.appendChild(download)
      download.click()
      download.remove()
      URL.revokeObjectURL(url)
      const timestamp = now.toISOString()
      localStorage.setItem(LAST_BACKUP_KEY, timestamp)
      setLastBackup(timestamp)
      setSuccess('Đã tạo và tải bản sao lưu xuống thiết bị.')
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Không thể tạo bản sao lưu.')
    } finally {
      setDownloading(false)
    }
  }

  const chooseFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setSuccess(null)
    setSelected(null)
    if (!file.name.toLowerCase().endsWith('.json')) {
      setError('Vui lòng chọn file JSON được tạo bởi Ví Mây.')
      return
    }
    if (file.size > MAX_BACKUP_SIZE) {
      setError('File sao lưu lớn hơn 10 MB và không thể xử lý an toàn.')
      return
    }
    setReading(true)
    try {
      const serialized = await file.text()
      const summary = inspectAppBackup(serialized)
      setSelected({ name: file.name, size: file.size, serialized, summary })
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'File sao lưu không hợp lệ.')
    } finally {
      setReading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const dropFile = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    void chooseFile(event.dataTransfer.files[0])
  }

  const restore = async () => {
    if (!selected) return 'Chưa chọn file sao lưu.'
    const issue = await restoreAppBackup(selected.serialized)
    if (issue) return issue
    setConfirming(false)
    setSelected(null)
    setError(null)
    setSuccess('Khôi phục thành công. Dữ liệu trên các trang đã được cập nhật.')
    return null
  }

  return (
    <div className="space-y-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild><Link to="/cai-dat">Cài đặt</Link></BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Sao lưu dữ liệu</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div>
        <p className="text-2xl font-semibold">Sao lưu &amp; Khôi phục dữ liệu</p>
        <p className="mt-1 text-sm text-ink-soft">Bảo vệ dữ liệu tài chính của bạn và dễ dàng khôi phục khi cần.</p>
      </div>

      {error && (
        <Alert variant="destructive" className="rounded-2xl bg-blush/20">
          <AlertTitle>Không thể hoàn tất</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {success && (
        <Alert className="rounded-2xl border-sage-dark/20 bg-sage/20 text-sage-dark">
          <CheckCircle2 />
          <AlertTitle>Đã hoàn tất</AlertTitle>
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="relative overflow-hidden border-sage-dark/10">
          <div className="absolute -right-12 -top-12 h-36 w-36 rounded-full bg-sage/20" />
          <div className="relative">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-sage/35 text-sage-dark">
              <CloudDownload className="h-6 w-6" />
            </span>
            <p className="mt-4 text-lg font-semibold">Sao lưu dữ liệu</p>
            <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-soft">
              Tải xuống bản sao dữ liệu Ví Mây để lưu trữ an toàn hoặc chuyển sang thiết bị khác.
            </p>

            <div className="mt-5 rounded-2xl bg-cream/80 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">Bản sao lưu gần nhất</p>
              <p className="mt-1 text-sm font-medium">{lastBackup ? dateTime(lastBackup) : 'Chưa tạo bản sao lưu'}</p>
              <p className="mt-1 text-xs text-ink-soft">File được lưu trực tiếp vào thư mục tải xuống của thiết bị.</p>
            </div>

            <Button
              type="button"
              size="lg"
              onClick={downloadBackup}
              disabled={downloading}
              className="mt-5 w-full rounded-xl bg-sage-dark text-cream shadow-soft hover:brightness-110"
            >
              {downloading ? <RefreshCw className="animate-spin" /> : <CloudDownload />}
              {downloading ? 'Đang tạo bản sao…' : 'Tải bản sao lưu (.JSON)'}
            </Button>

            <div className="mt-5 border-t border-ink/5 pt-4">
              <p className="text-sm font-medium">Dữ liệu được sao lưu</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {BACKUP_ITEMS.map((item) => (
                  <li key={item} className="flex items-center gap-2 text-sm text-ink-soft">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-sage/30 text-sage-dark">
                      <Check className="h-3 w-3" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>

        <Card>
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-lavender text-lavender-dark">
            <UploadCloud className="h-6 w-6" />
          </span>
          <p className="mt-4 text-lg font-semibold">Khôi phục dữ liệu</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">
            Chọn bản sao lưu đã tạo trước đó. Ví Mây sẽ kiểm tra file trước khi cho phép khôi phục.
          </p>

          <div
            onDragEnter={(event) => { event.preventDefault(); setDragging(true) }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={() => setDragging(false)}
            onDrop={dropFile}
            className={`mt-5 rounded-2xl border-2 border-dashed p-6 text-center transition ${
              dragging ? 'border-sage-dark bg-sage/20' : 'border-ink/10 bg-cream/60'
            }`}
          >
            <FileJson2 className="mx-auto h-8 w-8 text-sage-dark" />
            <p className="mt-3 text-sm font-medium">{reading ? 'Đang kiểm tra file…' : 'Kéo và thả file JSON vào đây'}</p>
            <p className="mt-1 text-xs text-ink-soft">hoặc chọn file từ thiết bị · tối đa 10 MB</p>
            <Label className="mt-4 inline-flex cursor-pointer rounded-xl focus-within:outline-2 focus-within:outline-solid focus-within:outline-offset-4 focus-within:outline-sage-dark">
              <Button type="button" variant="outline" asChild className="rounded-xl bg-white">
                <span><UploadCloud /> Chọn file sao lưu</span>
              </Button>
              <Input
                ref={inputRef}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={(event) => void chooseFile(event.target.files?.[0])}
                disabled={reading}
              />
            </Label>
          </div>

          {selected ? (
            <div className="mt-4 rounded-2xl border border-sage-dark/15 bg-sage/15 p-4">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-sage-dark">
                  <FileJson2 className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{selected.name}</p>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {fileSize(selected.size)} · Tạo {dateTime(selected.summary.createdAt)}
                  </p>
                  <p className="mt-2 text-xs text-ink-soft">
                    {selected.summary.shiftCount} ca · {selected.summary.accountCount} tài khoản ·{' '}
                    {selected.summary.transactionCount} giao dịch · {selected.summary.categoryCount} danh mục
                  </p>
                </div>
                <CheckCircle2 className="h-5 w-5 shrink-0 text-sage-dark" />
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-2xl bg-lavender/35 px-4 py-3 text-xs text-ink-soft">
              Chỉ file sao lưu tương thích với Ví Mây mới có thể được khôi phục.
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={!selected || reading}
            onClick={() => setConfirming(true)}
            className="mt-4 w-full rounded-xl border-blush-dark/20 text-blush-dark hover:bg-blush/30"
          >
            <History /> Khôi phục dữ liệu
          </Button>
        </Card>
      </div>

      <Alert className="rounded-2xl border-butter-dark/20 bg-butter/50">
        <ShieldCheck className="text-butter-dark" />
        <AlertTitle>Khôi phục an toàn</AlertTitle>
        <AlertDescription>
          <ul className="mt-2 space-y-1 text-ink-soft">
            <li>Khôi phục sẽ thay thế dữ liệu hiện tại bằng dữ liệu trong bản sao lưu.</li>
            <li>Hãy tải một bản sao của dữ liệu hiện tại trước khi tiếp tục.</li>
            <li>Chọn file chỉ để kiểm tra — dữ liệu chỉ thay đổi sau bước xác nhận thứ hai.</li>
          </ul>
        </AlertDescription>
      </Alert>

      <Card>
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky text-sky-dark">
            <LockKeyhole className="h-5 w-5" />
          </span>
          <div>
            <p className="font-semibold">Dữ liệu của bạn luôn riêng tư</p>
            <p className="mt-0.5 text-sm text-ink-soft">Toàn bộ quá trình được xử lý ngay trên thiết bị này.</p>
          </div>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <SecurityItem icon={HardDrive} title="Lưu trên thiết bị" text="Dữ liệu tài chính không được tải lên máy chủ." />
          <SecurityItem icon={ShieldCheck} title="Kiểm tra trước khi ghi" text="File được xác thực đầy đủ trước bước khôi phục." />
          <SecurityItem icon={WalletCards} title="Cất giữ an toàn" text="Nên lưu bản sao trong ổ đĩa hoặc kho cá nhân đáng tin cậy." />
        </div>
      </Card>

      {confirming && selected && (
        <RestoreConfirmModal
          file={selected}
          onClose={() => setConfirming(false)}
          onRestore={restore}
        />
      )}
    </div>
  )
}

function SecurityItem({ icon: Icon, title, text }: { icon: typeof ShieldCheck; title: string; text: string }) {
  return (
    <div className="rounded-2xl bg-cream/70 p-4">
      <Icon className="h-5 w-5 text-sage-dark" />
      <p className="mt-2 text-sm font-medium">{title}</p>
      <p className="mt-1 text-xs leading-relaxed text-ink-soft">{text}</p>
    </div>
  )
}

function RestoreConfirmModal({
  file,
  onClose,
  onRestore,
}: {
  file: SelectedBackup
  onClose: () => void
  onRestore: () => Promise<string | null>
}) {
  const [restoring, setRestoring] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <Modal
      title="Xác nhận khôi phục"
      icon={History}
      tint="butter"
      onClose={onClose}
      onSubmit={async (event) => {
        event.preventDefault()
        setRestoring(true)
        const issue = await onRestore()
        if (issue) {
          setError(issue)
          setRestoring(false)
        }
      }}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={restoring}>Huỷ</Button>
          <Button type="submit" variant="destructive" disabled={restoring} className="rounded-xl">
            {restoring ? <RefreshCw className="animate-spin" /> : <History />}
            {restoring ? 'Đang khôi phục…' : 'Thay thế và khôi phục'}
          </Button>
        </>
      }
    >
      <Alert className="border-butter-dark/20 bg-butter/50">
        <AlertTitle>Dữ liệu hiện tại sẽ bị thay thế</AlertTitle>
        <AlertDescription>
          Hãy chắc chắn bạn đã tải bản sao dữ liệu hiện tại trước khi tiếp tục.
        </AlertDescription>
      </Alert>
      <div className="rounded-2xl bg-cream p-3">
        <p className="truncate font-medium">{file.name}</p>
        <p className="mt-1 text-xs text-ink-soft">
          Bản sao ngày {dateTime(file.summary.createdAt)} · {file.summary.transactionCount} giao dịch
        </p>
      </div>
      {error && <p role="alert" className="rounded-xl bg-blush/40 px-3 py-2 text-blush-dark">{error}</p>}
    </Modal>
  )
}

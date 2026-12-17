import Card, { CardHeader } from '@/components/common/Card'
import { primaryBtn, secondaryBtn } from '@/features/wallet/accountMeta'
import { useCloudAccount } from './CloudAccountProvider'

export default function CloudAccountSettings() {
  const account = useCloudAccount()
  return <Card>
    <CardHeader title="Tài khoản & lưu dữ liệu đám mây" />
    <p className="text-sm font-medium">{account.user ? `Đã đăng nhập: ${account.user.email ?? 'Google'}` : 'Chưa đăng nhập'}</p>
    <p role="status" className="mt-2 text-sm">{account.status}</p>
    {account.error && <p role="alert" className="mt-2 text-sm text-blush-dark">{account.error}</p>}
    <p className="mt-2 text-sm leading-relaxed text-ink-soft">Đăng nhập Ví Mây để lưu ca làm, ví và thu chi theo tài khoản. Kết nối Calendar là quyền riêng, không tự bật khi đăng nhập.</p>
    <div className="mt-4 flex flex-wrap gap-2">
      {account.user ? <><button type="button" className={secondaryBtn} onClick={() => void account.retry()}>Thử lưu lại</button><button type="button" className={secondaryBtn} onClick={() => void account.logout()}>Đăng xuất</button></>
        : <button type="button" className={primaryBtn} onClick={() => void account.login()}>Đăng nhập Google để lưu dữ liệu</button>}
    </div>
    <p className="mt-3 text-xs text-ink-soft">Dữ liệu trên máy chỉ được chuyển lên khi bạn xác nhận. Đồng bộ không thay thế bản sao dự phòng; vẫn nên giữ JSON khi cần phục hồi.</p>
  </Card>
}

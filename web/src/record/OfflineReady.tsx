import { Button } from '../components/ui/Button'
import { useInfoNote } from '../components/ui/InfoNote'
import { useCopyState } from '../lib/offline'
import { isIOS, isStandalone } from '../lib/push'
import { cx } from '../lib/format'

/** 紀錄比賽, before a game: whether this device opens the page without a network too (lib/offline). On an iPad or iPhone
 *  Safari and the home-screen icon are two places, each with its own copy and sign-in: the line says which one it is. */
export function OfflineReady() {
  const { state, again } = useCopyState(true)
  const inSafari = isIOS() && !isStandalone()
  const note = useInfoNote(<>
    比賽前，在要帶去的裝置上有網路時打開這頁，看到綠點就可以。{isIOS() && 'Safari 和主畫面圖示是分開的：用哪一個記，就要在哪一個登入、打開這頁一次。'}
    沒有網路時照常記，紀錄先存在這台裝置；回到有網路的地方再打開網站，就會自動上傳。
  </>, { what: '離線使用', className: 'text-[13px]' })
  if (!state || state === 'off') return null
  const text = state === 'ready' ? (inSafari ? '這個 Safari 沒有網路也打得開（主畫面圖示要另外打開一次）' : '這台裝置沒有網路也打得開')
    : state === 'getting' ? '正在存離線用的檔案…'
      : state === 'missing' ? '離線用的檔案還沒存好' : '這個瀏覽器沒有網路時打不開'
  return (
    <div className="-mt-1">
      <div className="flex items-center gap-2 flex-wrap text-[13px] text-ink-2">
        <span role="status" className="inline-flex items-center gap-2">
          <span aria-hidden className={cx('size-2 rounded-full shrink-0', state === 'ready' ? 'bg-good' : 'bg-warning')} />{text}
        </span>
        {state === 'missing' && <Button size="sm" variant="outline" onClick={again}>再試一次</Button>}
        {note.button}
      </div>
      {note.panel}
    </div>
  )
}

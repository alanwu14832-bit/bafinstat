import { Fragment, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/layout/PageHeader'
import { TEAM, teamAsset } from '../config/team'
import { Card } from '../components/ui/Card'
import { PitchLegend } from '../components/ui/PlayByPlay'
import { RESULT_HELP } from '../data/recordingHelp'
import { SEASON_START, seasonNote } from '../data/seasons'
import { useAccess } from '../hooks/useAccess'

const TEMPLATE_URL = (import.meta.env.VITE_TEMPLATE_URL as string | undefined) ?? `${import.meta.env.BASE_URL}BAFIN_棒球數據總表.xlsx`

const PAGES: Record<string, string> = { 相簿: '/photos', 比賽: '/games', 先發陣容: '/lineup', 紀錄比賽: '/record', 球員: '/players', 即時比分: '/live', 資料匯入: '/import', 數據字典: '/dictionary', 總覽: '/', 打擊: '/batting', 投球: '/pitching', 守備: '/fielding', 紀錄簿: '/recordbook', 賽前近況: '/pregame',
  // batch 3: 投手休息表, 練習紀錄, 紀錄員小抄
  投手休息表: '/pitching/rest', 練習紀錄: '/record?practice=1', 紀錄員小抄: '/guide/cheatsheet' }
const pageLink = 'text-ink underline decoration-[color-mix(in_srgb,var(--ink)_30%,transparent)] underline-offset-2 hover:decoration-[var(--ink)] transition-colors motion-reduce:transition-none'

/** A page name in running text, as a link to that page. */
function PageLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className={pageLink}>{children}</Link>
}

/** Turns 「相簿」-style page names (and 資料匯入頁) in an FAQ answer into links; sheet names such as 「設定」 stay text. */
function withPageLinks(text: string): ReactNode {
  const parts = text.split(/(「(?:相簿|比賽|先發陣容|紀錄比賽|球員|即時比分|賽前近況|投手休息表|練習紀錄|紀錄員小抄)」|資料匯入(?=頁))/)
  return parts.map((part, i) => {
    const name = part.replace(/[「」]/g, '')
    if (i % 2 === 0 || !PAGES[name]) return <Fragment key={i}>{part}</Fragment>
    return <Fragment key={i}>{part.startsWith('「') ? '「' : ''}<PageLink to={PAGES[name]}>{name}</PageLink>{part.startsWith('「') ? '」' : ''}</Fragment>
  })
}

/** Badge-shaped link to a page, for the 「賽後怎麼看數據」 list. */
function PageChip({ name }: { name: string }) {
  return (
    <Link to={PAGES[name]} className="press inline-flex items-center h-6 px-2 rounded-[6px] text-[12px] font-medium bg-surface-2 text-ink hover:bg-surface-3 transition-colors motion-reduce:transition-none whitespace-nowrap">
      {name}
    </Link>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="size-6 rounded-[6px] bg-surface-2 text-ink text-[12px] font-semibold grid place-items-center shrink-0 tnum mt-0.5">{n}</span>
      <div className="min-w-0"><div className="text-[13px] font-medium text-ink leading-6">{title}</div><div className="text-[13px] text-ink-2 mt-0.5 leading-relaxed">{children}</div></div>
    </li>
  )
}

/** 登入 is in two places: behind 更多 where the bottom tabs are, at the foot of the sidebar elsewhere. */
const SIGN_IN = '登入在哪裡：手機、iPad 按最下面的「更多」，「登入」在選單最底下；電腦在左下角。'

/** What someone who watches or plays asks. */
const READER_FAQ: Array<[string, string]> = [
  ['即時比分怎麼看？', '「即時比分」每 5 秒更新一次，不用登入。最上面是比分、局數、壘包和 S／B／O（好球、壞球、出局），下面是逐局比分和 R H E。「本打席」有打者、投手今天的成績和這個打席的每一球（壞＝壞球、好＝好球、空＝揮空、界＝界外、擊＝打進場內）。再下面切換「文字轉播｜Box Score」。沒有比賽的時候，顯示最近一場和下一場。'],
  ['比賽開打、得分時可以通知我嗎？', '可以。到「即時比分」按「比賽通知」，勾要通知的事（開打、得分、終場）再開啟。iPhone、iPad 要先把網站加到主畫面：在 Safari 按「分享」→「加入主畫面」，再從主畫面的圖示打開（iOS 16.4 以上）。'],
  ['文字轉播是什麼？', '整場兩隊的每個打席各寫成一句話，全部照紀錄自動產生。「即時比分」上新的在最上面，比賽頁的「文字轉播」分頁適合賽後回顧。局數按鈕會跳到那個半局，「得分」「安打」只看那些打席；點一個打席看每一球和球打到哪裡。'],
  ['「本打席」下面那一行小數據是怎麼來的？', `每個半局開始時，網站從已存下的紀錄照固定規則挑一則，點一下看全文，例如得點圈打擊率、連續安打；不是 AI 寫的，樣本太少就不挑，同一場不重複。「本季」是${SEASON_START === 1 ? '今年' : `這一季（${seasonNote()}）`}。對方沒記姓名時寫第幾棒。`],
  ['篩選怎麼用？', '杯賽、守位、對手、勝敗都能複選，選好幾個代表「其中任何一個都算」；不同的篩選一起套用。手機按「篩選」打開。標題下面每個選項的 ✕ 可以單獨拿掉。每一頁只放用得到的篩選（守位只在打擊、守備、球員頁）；有兩季以上的比賽時，先看最近一季；要看其他季，期間選「全部」，或自己填起訖日期。複製網址給別人，打開也是同樣的篩選。'],
  ['可以把成績做成 IG 限時動態嗎？', '可以。「球員」頁或比賽頁按「限動」，選卡片（單場、本季、里程碑；比賽頁還有全隊總結），可以加照片、換要放的數字和文字。手機按「分享」再選 Instagram，電腦按「下載圖片」。比賽頁的「全隊每人一張」一次做好整隊的卡片。照片只留在你的裝置上，不會上傳。'],
  ['想用自己在 IG 拍的照片或影片當背景？', '按「限動」後選「IG 貼紙」，挑樣式和顏色，按「複製貼紙」。在 Instagram 限時動態點「Aa」、長按選「貼上」，貼紙就疊在上面。貼不上的話改按「下載貼紙」，再從 IG 的貼圖加這張圖。'],
  ['擊球剖面、多跑壘的統計在哪？', '「打擊」和「投球」的成績表按「擊球剖面」：滾地、平飛、飛球的比例，拉打、反方向，弱、中、強擊球。多跑一個壘（XBT%）、擴張被殺、被刺殺在「打擊」的「過程指標」最右邊。每個比率只算有記那一項的擊球；強度是紀錄員判斷的，不是球速。'],
  ['投手要休幾天？', `看「投手休息表」：依 MLB Pitch Smart 19–22 歲的建議（不是聯盟規定），列出每位投手最近的用球數、要休幾天、最早哪天可以再投，以及單日超過 ${TEAM.pitchRest.dailyMax} 球、連續 ${TEAM.pitchRest.maxConsecutiveDays + 1} 天出賽的提醒。`],
  ['比賽照片和影片在哪？', '在「相簿」，照杯賽分組，不用登入；比賽頁的「摘要」也有這場的「照片與影片」。點開會到 Google Drive 或 YouTube。'],
  ['ERA 用幾局換算？', `${TEAM.innings} 局。`],
  ['誰看得到什麼？', `${TEAM.openStats ? '看數據不用登入，所有頁面的成績所有人都看得到。' : '不用登入：即時比分、比賽（含每場成績）、紀錄簿、相簿、數據字典，總覽看戰績和最近比賽。球員、教練登入後看全部數據。'}${TEAM.openPregame ? '' : '賽前近況給教練、紀錄員和管理者看。'}紀錄員還能紀錄比賽、修改資料；管理者還能管理帳號。${SIGN_IN}`],
  ['第一次登入怎麼做？', `跟管理者要邀請碼，按「登入」→「第一次使用」，輸入 email、邀請碼並設定密碼。說「這個 email 已經有帳號」的話，照樣輸入邀請碼，密碼填你當時設定的那組。忘記密碼請找管理者重設。${SIGN_IN}`],
]

/** What a 紀錄員 asks. */
const RECORDER_FAQ: Array<[string, string]> = [
  ['可以兩台裝置一起記嗎？', '同一場比賽一次只能用一台記。另一台接著記的話，原來這台會停下來，問你要「接續另一台的紀錄」還是「用這台的進度取代雲端」，選好之前兩邊的紀錄都不會不見。手機沒電要換一台，在新的那台打開「紀錄比賽」，從「雲端有進行中的比賽」接續。'],
  ['紀錄時怎麼知道有沒有存到雲端？', '看按鈕下方的狀態列：綠點「已同步到雲端」＝最新一球已經在雲端；黃點「還沒同步」＝正在送；「沒有網路」＝進度先存在這台裝置，連上後會自動同步，可以繼續記。紅字「同步失敗」時按「重試儲存」，成功之前先別關掉這頁。'],
  ['球場沒有網路，可以記嗎？', '可以。比賽前一天或當天，在有網路的地方用要帶去的那台裝置登入、打開「紀錄比賽」，看到綠點「這台裝置沒有網路也打得開」就好。iPad、iPhone 的 Safari 和主畫面圖示是分開的，用哪一個記，就在哪一個做一次。沒有網路時照常記，結束比賽按「先存在這台」，可以接著記下一場。回到有網路的地方打開網站，就會自動上傳；上傳之前不要清除瀏覽器資料，也不要刪掉主畫面圖示。'],
  ['擊進場內之後要先按結果，還是先按球打到哪？', '都可以。先點落點、軌跡和打者到哪，網站會判斷結果（上面寫「自動判斷」），改跑者的去向會重新判斷；失誤上壘、界外接殺、場地規則在「特殊狀況」點。想自己決定就直接點結果。'],
  ['落點、軌跡一定要選嗎？', '要。打進場內的球都要選落點和軌跡才能送出，按鈕下面會寫還沒選哪一個；強度選填。以前的比賽缺這些照樣能儲存，「修改資料」會標「缺落點」「缺軌跡」。比率只用有記那一項的球來算。'],
  ['三游穿越安打的落點要填三壘還是左外野？', '都不是：落點記「處理球的人」，沒人碰到的穿越球填縫隙：56 三游、46 二游（中間）、34 一二、78 左中、89 右中。出局一律填處理球的守備員 1–9。'],
  ['要先排陣容再開始記嗎？', '建議先排。到「先發陣容」選這份是哪一場，排守位和打序，再點今天有到的板凳。陣容存在這台裝置，開「紀錄比賽」時自動帶入，也能複製成文字貼到群組。開賽前填到一半切到別的 App，回來還在（只保留當天）。'],
  ['打序只有 7 棒，或 10、12 棒怎麼記？', '「打序人數」選 7 到 12 棒，對方的選「對方打序人數」；比賽中也可以在「換人」畫面下方改。'],
  ['換人和當日登錄名單？', '「換人」可以選任一棒，代打、守備調動都在這裡；不選人就是只改守位。被換下的人能不能再上，看「被換下的球員」的設定（友誼賽預設自由替換）。失誤、刺殺、守備局數都算給當時實際守那個位置的人。每次換人都會存成這場的「登錄名單」；以前的比賽在「修改資料」→「登錄名單」補，再到「守備」按「依登錄名單重算失誤」。'],
  ['對方投手左右投、打者左右打？', '我隊第一次打擊前會問對方投手左投或右投，看不出來按「不知道」。對方每位打者第一次上場要選左打或右打，同一棒再上來會自動帶入。記錯了：投手點「對方 右投」按鈕選「更正這位投手」，換投選「對方換投」；賽後在「修改資料」也能改。我隊打者的左右打在球員名單的「打擊慣用」。'],
  ['要不要記對方打者姓名？', '選填，預設只記第幾棒。開始前勾「記對方打者姓名」就可以填，或帶入上次對這隊的打序。姓名是公開的，建議只記背號，例如「12號」。對方代打按「對方代打」，代跑點壘包上的跑者按「換上代跑」，姓名都可以空著。'],
  ['盜壘、暴投、投手犯規這種投球之間的跑壘？', '點計分條上的壘包打開跑者面板，點跑者再點發生的事；所有跑者都進一壘的暴投、捕逸，直接按投球按鈕下方的「暴投」「捕逸」。投手犯規是面板最上面的「投手犯規・全部進壘」。賽後在「修改資料」那個打席的「逐球」補。'],
  ['安打時跑者多跑一個壘？', '在「跑者去向」把他設到比預設更遠的壘，旁邊選「趁傳（不算失誤）」或「失誤進壘」。失誤進壘算一次失誤，那一分不算打點。'],
  ['跑者出局怎麼記？「壘死」和「自己跑壘失誤」差在哪？', '跑者在壘上出局一律點「壘死」（打者那一列叫「出局」），再確認死在哪個壘包。衝過頭、飛球回不去、離壘被觸殺這種自己跑壞的，才再勾「自己跑壘失誤」。內滾抓前面的跑者、打者安全上壘是「野選」，兩人都出局是「雙殺」。'],
  ['失誤怎麼記？計分板的 E 怎麼算？', '打擊結果「失誤」、捕手妨礙、失誤進壘和沒讓人多跑的失誤，各算一次。結果是「失誤」時，落點的守備員就是失誤的人，不對的話在「這次失誤算給」換人，不用再點一次。其他的失誤按投球按鈕下方的「對方失誤」或「我隊失誤」。'],
  ['高飛球被接殺、三壘跑者回來得分？', '記「犧飛」（不算打數、算打點）。先按了「外飛」再把跑者改成「得分」，網站會自動改成犧飛。兩出局時接殺就是第三個出局，跑者的分不算。漏接讓跑者得分要記「失誤」。'],
  ['延長賽突破僵局？', `預設從第 ${TEAM.innings + 1} 局起，每個半局一開始一、二壘有人、無人出局。到那一局會出現「延長賽突破僵局」卡片，按「放上跑者」就排好；不用就按「這局不用」。從第幾局開始、放哪幾壘，在卡片的「改規則」改。這些跑者不算打席，對方的突破僵局跑者得分算非自責分。`],
  ['換投、沒打完的打席，球數算誰的？', '已經投的球算投的人。半局在打席中途結束時，會多一列「未完成打席」，球數照算，打者下一局重新打。換投後還沒投球就牽制出局，出局算上場的投手。'],
  ['可以記球速嗎？', '可以。開始前或比賽中勾「紀錄我隊投手球速」或「紀錄對方投手球速」，每按一球就會跳出數字鍵盤，沒測到可以跳過。打錯了在「修改資料」那個打席的「球速」改。'],
  ['勝投、中繼、比賽時間？', '按「結束比賽」時選勝投、敗投、救援、中繼；同一位投手只能是勝投、中繼、救援其中一個。開賽和結束時間自動帶入，看影片補記請改成實際的時間。之後都能在「修改資料」的比賽資訊改。'],
  ['主客場設錯，或比賽中記錯了？', '剛按錯的按「復原」。更早的打席從「逐打席」點開，逐球、結果、跑者、落點都能改，現在這個半局會跟著重算。還沒送出第一個打席之前，下方有「切換主客場」；已經記了打席，就等結束後到「修改資料」改主客。插入、刪除打席也在那裡。'],
  ['比賽結束後要改資料？', '到「比賽」點那一場 →「修改資料」：比賽資訊、每個打席、守備、登錄名單都能改，儲存後數據立即重算。投手記錯人，改他第一個打席，網站會問要不要連後面幾個打席一起改。'],
  ['隊內賽怎麼記？', '「紀錄比賽」最上面選「隊內賽」，填兩隊隊名和先發，記法和一般比賽一樣，兩隊的人都有成績。隊內賽不算戰績，數據預設也不算；篩選的「隊內賽」選「含隊內賽」才會加進去。'],
  ['怎麼練習？', '按「練習紀錄」，不用登入。畫面和正式紀錄一樣，但只存在這台裝置，不會同步，也不算進任何數據。「紀錄員小抄」可以印成一張 A4 帶到球場。'],
  ['賽程怎麼排？', '「比賽」頁的「賽程」按「新增賽程」，填日期、時間、對手、主客、場地。比賽當天在「紀錄比賽」用「從賽程帶入」選這場。還沒打的比賽不算進任何統計。'],
  ['照片和影片怎麼放上來？', '照片放 Google Drive，影片放 YouTube（不公開）或 Google Drive，共用設成「知道連結的使用者：檢視者」。到比賽頁「摘要」的「照片與影片」，或「相簿」頁那場比賽的「補上」貼上連結；不是比賽的活動按「新增相簿」。管理者可以在帳號管理勾「可編輯相簿」，讓球員、教練也能放。'],
  ['報名名單、球員名單在哪裡改？', '到「球員」頁點球員的名字打開名單，最下面有「報名名單」和「編輯名單」。報名名單每個杯賽每年一份，先發陣容和紀錄比賽選到那個杯賽時只列報名的人。編輯名單可以新增、改名（所有紀錄一起改）、改背號和守位、設成離隊或畢業，或匯入 Excel。主、副守位也可以選 IF 內野手、OF 外野手、UT 工具人。'],
  ['怎麼開帳號？', '管理者到帳號管理輸入 email、選身分，會出現一組 10 碼邀請碼，只顯示一次。按「複製訊息」私下傳給對方（裡面有網址、邀請碼和步驟），設好寄信功能的話也會自動寄出。人多就選「整批新增」，一行一個 email。有人忘記密碼，照名單下面的說明重設。'],
  ['快速登入怎麼用？', '紀錄員或管理者到資料匯入頁的「快速登入」設一組密碼。對方按「登入」→「快速登入」輸入它，那台裝置就能紀錄和修改比賽一段時間，但不能管理帳號。換密碼或關閉時，所有快速登入的裝置都會登出。'],
  ['同一場比賽改了 Excel 要重傳？', '「合併」只會加入新的比賽ID；要用總表覆蓋雲端，選「以此檔取代雲端全部資料」。只改幾個打席的話，用「修改資料」比較快。'],
]

function Faq({ title, items }: { title: string; items: Array<[string, string]> }) {
  return (
    <Card title={title}>
      <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
        {items.map(([q, a]) => (<div key={q}><dt className="text-[13px] font-medium text-ink">{q}</dt><dd className="text-[13px] text-ink-2 mt-1 leading-relaxed break-words">{withPageLinks(a)}</dd></div>))}
      </dl>
    </Card>
  )
}

const READING: Array<[string[], string]> = [
  [['總覽'], '戰績和每一場的比分（點一場打開它）、四個人的近況、我隊和對手、各局得分、打席最多的十個人、投最多局的五個人、累計得失分差、OPS 走勢；期間跨季時多了逐月得失分和逐季戰績。上方篩選可以只看某個杯賽、某段期間、某個對手或主客場。'],
  [['打擊', '投球', '守備'], '點欄位標題排序；點一列打開那位球員的摘要，再按「看完整球員頁」。打擊、投球的成績表有四組欄位：基本、進階、過程指標、擊球剖面。手機還可以切成卡片。'],
  [['球員'], '點名字換人。個人數據、隊內百分位、落點、逐場紀錄和累積走勢；「生涯」有逐季成績、個人最佳和里程碑，不受上方篩選影響。'],
  [['比賽'], '「賽程」是接下來的比賽，可以加到日曆。「成績」點任一場：摘要、文字轉播、攻守成績、逐球・打擊、逐球・投球、登錄名單。'],
  [['賽前近況'], '下一場的對手：交手紀錄、我隊近況、投手可用度、對方打線。'],
  [['紀錄簿'], '單場、單季、生涯與球隊紀錄前幾名，不受上方篩選影響；打擊率、防禦率這類率值要達規定打席或規定局數才列入。'],
  [['數據字典'], '每一項指標的意思和公式。'],
]

export function GuidePage() {
  const { level } = useAccess()
  const recorder = level >= 2
  const reading = (
    <>
      <Card title="賽後怎麼看數據">
        <ul className="text-[13px] text-ink-2 flex flex-col gap-3 leading-relaxed">
          {READING.map(([pages, text]) => <li key={pages[0]} className="flex flex-col items-start gap-1 sm:flex-row sm:gap-2.5"><span className="sm:mt-px shrink-0 inline-flex gap-1">{pages.map((n) => <PageChip key={n} name={n} />)}</span><span>{text}</span></li>)}
        </ul>
      </Card>
      <Faq title="常見問題" items={READER_FAQ} />
    </>
  )
  const code = 'text-[12px] bg-surface-2 rounded px-1 py-0.5'
  const recording = (
    <>
      <Card title="比賽當天怎麼記">
        <ol className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
          <Step n={1} title="賽前：排好這場">在「<PageLink to="/games?view=schedule">比賽</PageLink>」的「賽程」新增這場，再到「<PageLink to="/lineup">先發陣容</PageLink>」排守位、打序和板凳。第一次記，先用「<PageLink to="/record?practice=1">練習紀錄</PageLink>」記半局，並印一張「<PageLink to="/guide/cheatsheet">紀錄員小抄</PageLink>」。</Step>
          <Step n={2} title="開始紀錄">打開「<PageLink to="/record">紀錄比賽</PageLink>」（手機、iPad 最下面的「紀錄」），「從賽程帶入」選這場，按「開始紀錄」。</Step>
          <Step n={3} title="逐球點按">每投一球點一下。擊進場內之後，先點球打到哪、誰到哪，網站會判斷結果；也可以直接點結果。局數、出局、壘上、得分和自責分自動算好，即時比分跟著更新。</Step>
          <Step n={4} title="結束比賽">按「結束比賽」，選勝投、敗投、救援、中繼，確認時間。要改的地方到比賽頁按「修改資料」。</Step>
        </ol>
      </Card>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-5">
        <Card title="打擊結果怎麼選">
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
            {RESULT_HELP.map(([k, v]) => (<div key={k}><dt className="text-[13px] font-medium text-ink">{k}</dt><dd className="text-xs text-ink-2 mt-0.5">{v}</dd></div>))}
          </dl>
        </Card>
        <Card title="代碼與自責分">
          <div className="flex flex-col gap-2">
            <div className="text-xs font-medium text-ink">逐球代碼</div>
            <PitchLegend />
            <div className="text-xs font-medium text-ink mt-2">結果代碼</div>
            <div className="text-xs text-ink-2 leading-relaxed">I／II／III 這個打席造成第 1／2／3 個出局・L 殘壘・R 得分（投球表：R 非自責、ER 自責）</div>
            <div className="text-xs font-medium text-ink mt-2">自責分怎麼判定</div>
            <div className="text-xs text-ink-2 leading-relaxed">
              系統自動判定（棒球規則 9.16）：把這半局「沒有失誤、沒有捕逸」重打一次，在三出局前回本壘的分才是自責分。暴投、盜壘、保送造成的失分仍算自責。
              換投時，跑者算在讓他上壘的投手身上，後援投手不能算前面錯過的出局機會。
              漏接界外飛球讓打者多了機會這種情況系統不會知道，請自己點那一分改成自責或非自責，系統之後不會再改它。
            </div>
          </div>
        </Card>
      </div>
      <Faq title="紀錄常見問題" items={RECORDER_FAQ} />
      <Card title="用 Excel 記">
        <ol className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
          <Step n={1} title="新增這場"><a className="underline underline-offset-2 text-ink" href={TEMPLATE_URL} download>下載總表</a>，整隊只維護這一個檔案。在「比賽清單」新增一列，比賽ID 用 <code className={code}>G+日期+場次</code>，例如 <code className={`${code} tnum`}>G20251010-01</code>；杯賽與對手名稱要先在「設定」的清單裡。</Step>
          <Step n={2} title="複製三張單場模板">單場-摘要、單場-打擊、單場-投球各建立一份副本。在單場-摘要的 C2 填同一個比賽ID，填先發打序與守位；賽後填勝投／敗投／救援。</Step>
          <Step n={3} title="每個打席一列">我隊進攻填單場-打擊，對方進攻填單場-投球：局、棒次、逐球、打擊結果、落點、軌跡、強度、結果代碼。選填的「出局(前)」「壘上(前)」是打出結果的那一球投出時幾出局、壘上有誰（無／1／2／3／12／13／23／123），得點圈打擊率靠它算。</Step>
          <Step n={4} title="貼回總表、上傳">核對 R／H／E，再把有資料的列（A 欄到「球速」欄）<strong className="font-medium text-ink">貼上值</strong>到「打席紀錄」「投球紀錄」「守備紀錄」。到「<PageLink to="/import">資料匯入</PageLink>」拖入檔案，選「合併」。只含三張單場工作表的檔案也可以。</Step>
        </ol>
      </Card>
    </>
  )
  // 2026-12-22: someone who watches or plays reads about the numbers first; the recorder's part comes after (and first for a 紀錄員)
  return (
    <>
      <PageHeader title="使用指南"
        actions={<img src={teamAsset(TEAM.logo)} alt={TEAM.short} width={56} height={56} className="h-14 w-auto rounded-[var(--radius-sm)] bg-white border border-border p-1" onError={(e) => { e.currentTarget.style.display = 'none' }} />} />
      {recorder ? <>{recording}{reading}</> : <>{reading}<h2 className="text-[17px] font-semibold text-ink mt-2">給紀錄員</h2>{recording}</>}
    </>
  )
}

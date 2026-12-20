import { type MouseEvent, type SubmitEvent, useLayoutEffect, useRef, useState } from 'react'
import { createLatest } from '../../../shared/latest'
import { withUniqueIds } from '../../../shared/ornamentEdit'
import { RECOMMENDED_PRESETS } from '../../../shared/presets'
import type { PlacedOrnament, TreePreset } from '../../../shared/types'
import { MAX_CUSTOM_PRESETS, MAX_PRESET_NAME_LENGTH } from '../../../shared/widgetState'
import PanelMessage, { type Message } from './PanelMessage'
import SharePanel from './SharePanel'
import { usePanelMessage } from './usePanelMessage'
import './presets.css'

/** 삭제는 되돌릴 수 없으므로 이보다 빠르게 이어 누른 클릭으로는 확인 단계를 넘기지 않는다. */
const DELETE_CLICK_GAP_MS = 500

interface Props {
  hidden: boolean
  customPresets: TreePreset[]
  /** 지금 미리보기에 있는 배치. 저장은 이 배치를 쓴다. */
  ornaments: PlacedOrnament[]
  /** 입력 중인 프리셋 이름. 공유 버튼도 쓰므로 편집 화면이 보관한다. */
  name: string
  onNameChange: (name: string) => void
  /** 프리셋을 불러오거나 저장하면 그 이름을 알린다. */
  onTitleChange: (title: string) => void
  /** 불러온 배치를 확인 없이 초안에 넣는다. */
  onLoad: (ornaments: PlacedOrnament[]) => void
}

export default function PresetPanel({
  hidden,
  customPresets,
  ornaments,
  name,
  onNameChange,
  onTitleChange,
  onLoad
}: Props): React.JSX.Element {
  const busyRef = useRef(false)
  const deleteClickRef = useRef(-Infinity)
  const [busy, setBusy] = useState(false)
  /** 저장을 기다리는 동안 다른 프리셋을 불러오거나 이름을 고치면 늦은 저장 결과가 그 값을 덮지 않게 한다. */
  const [touchTitle] = useState(() => createLatest())
  const [touchName] = useState(() => createLatest())
  const [deleting, setDeleting] = useState<string | null>(null)
  const [message, messages] = usePanelMessage(hidden)
  const full = customPresets.length >= MAX_CUSTOM_PRESETS

  // 탭을 떠나면 삭제 확인을 취소한다. 입력하던 이름은 남겨 둔다.
  useLayoutEffect(() => {
    if (hidden) setDeleting(null)
  }, [hidden])

  const load = (preset: TreePreset): void => {
    onLoad(withUniqueIds(preset.ornaments))
    touchTitle()
    onTitleChange(preset.name)
  }
  /** 저장·삭제는 한 번에 하나만 요청한다. */
  const request = async (action: () => Promise<Message>, failure: string): Promise<void> => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    messages.show(null)
    const pending = messages.begin()
    try {
      pending.show(await action())
    } catch (error) {
      console.error(failure, error)
      pending.show({ text: failure, failed: true })
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }
  const save = (event: SubmitEvent): void => {
    event.preventDefault()
    const saving = name.trim()
    if (saving === '' || full) return
    void request(async () => {
      const isTitleLatest = touchTitle()
      const isNameLatest = touchName()
      await window.api.presets.save(saving, ornaments)
      // 저장한 뒤 한 번 더 눌러도 같은 프리셋이 또 생기지 않게 비운다.
      if (isNameLatest()) onNameChange('')
      if (isTitleLatest()) onTitleChange(saving)
      return { text: `'${saving}'을(를) 저장했습니다.`, failed: false }
    }, '프리셋을 저장하지 못했습니다. 다시 시도해 주세요.')
  }
  const remove = (event: MouseEvent, preset: TreePreset): void => {
    const quick = event.timeStamp - deleteClickRef.current < DELETE_CLICK_GAP_MS
    deleteClickRef.current = event.timeStamp
    if (quick) return
    if (deleting !== preset.id) {
      setDeleting(preset.id)
      return
    }
    setDeleting(null)
    void request(async () => {
      await window.api.presets.delete(preset.id)
      return { text: `'${preset.name}'을(를) 지웠습니다.`, failed: false }
    }, '프리셋을 지우지 못했습니다. 다시 시도해 주세요.')
  }

  return (
    <div className="presets" hidden={hidden}>
      <section>
        <h2>추천 프리셋</h2>
        <ul>
          {RECOMMENDED_PRESETS.map((preset) => (
            <li key={preset.id}>
              <button type="button" onClick={() => load(preset)}>
                {preset.name}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2>
          내 프리셋 {customPresets.length}/{MAX_CUSTOM_PRESETS}
        </h2>
        {/* 저장한 뒤 목록이 늘어나도 누르던 버튼 자리에 삭제 버튼이 오지 않게 목록 위에 둔다. */}
        <form onSubmit={save}>
          <input
            type="text"
            aria-label="프리셋 이름"
            placeholder="프리셋 이름"
            maxLength={MAX_PRESET_NAME_LENGTH}
            value={name}
            onChange={(event) => {
              touchName()
              onNameChange(event.target.value)
            }}
          />
          <button type="submit" disabled={busy || full || name.trim() === ''}>
            저장
          </button>
        </form>
        <ul>
          {customPresets.map((preset) => (
            <li key={preset.id}>
              <button type="button" title={preset.name} onClick={() => load(preset)}>
                {preset.name}
              </button>
              <button
                type="button"
                aria-label={`${preset.name} ${deleting === preset.id ? '삭제 확인' : '삭제'}`}
                disabled={busy}
                onClick={(event) => remove(event, preset)}
                onBlur={() => setDeleting(null)}
              >
                {deleting === preset.id ? '삭제 확인' : '삭제'}
              </button>
            </li>
          ))}
        </ul>
        {full && (
          <p>
            내 프리셋은 {MAX_CUSTOM_PRESETS}개까지 저장할 수 있습니다. 새로 저장하려면 하나를 지워
            주세요.
          </p>
        )}
        <PanelMessage message={message} />
      </section>
      <SharePanel hidden={hidden} onImport={load} />
    </div>
  )
}

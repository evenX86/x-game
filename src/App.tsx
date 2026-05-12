import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Clock3,
  Play,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  Star,
  X,
} from 'lucide-react'
import './App.css'

type Difficulty = 'easy' | 'medium' | 'hard'
type View = 'start' | 'countdown' | 'game' | 'config' | 'result'

type WordPair = {
  id: string
  english: string
  chinese: string
}

type GameConfig = {
  duration: number
  difficulty: Difficulty
  correctPairs: WordPair[]
  distractors: WordPair[]
}

type BubbleTemplate = WordPair & {
  type: 'correct' | 'distractor'
}

type FallingBubble = BubbleTemplate & {
  runId: string
  x: number
  y: number
  size: number
  speed: number
  color: 'cyan' | 'orange' | 'green' | 'purple'
  status: 'falling' | 'good' | 'bad'
}

type FloatingText = {
  id: string
  text: string
  x: number
  y: number
  tone: 'good' | 'bad' | 'combo'
}

type LearningLog = {
  id: string
  english: string
  chinese: string
  reason: 'wrong' | 'missed'
}

const STORAGE_KEY = 'sam-word-match-config'

const defaultConfig: GameConfig = {
  duration: 47,
  difficulty: 'medium',
  correctPairs: [
    { id: 'expect', english: 'expect', chinese: '期待' },
    { id: 'daily', english: 'daily', chinese: '日常地' },
    { id: 'quite', english: 'quite', chinese: '十分' },
    { id: 'garden', english: 'garden', chinese: '花园' },
    { id: 'through', english: 'through', chinese: '通过' },
    { id: 'prize', english: 'prize', chinese: '奖项' },
    { id: 'whether', english: 'whether', chinese: '是否' },
    { id: 'price', english: 'price', chinese: '价格' },
    { id: 'change', english: 'change', chinese: '改变' },
  ],
  distractors: [
    { id: 'except', english: 'expect', chinese: '除...之外' },
    { id: 'diary', english: 'daily', chinese: '日记' },
    { id: 'quiet', english: 'quite', chinese: '安静' },
    { id: 'grader', english: 'garden', chinese: '花匠' },
    { id: 'though', english: 'through', chinese: '虽然' },
    { id: 'cost', english: 'prize', chinese: '价格' },
    { id: 'weather', english: 'whether', chinese: '天气' },
    { id: 'award', english: 'price', chinese: '奖项' },
    { id: 'chance', english: 'change', chinese: '机会' },
  ],
}

const palette: FallingBubble['color'][] = ['cyan', 'orange', 'green', 'purple']

const difficultySpeed: Record<Difficulty, number> = {
  easy: 4,
  medium: 5,
  hard: 7,
}

const spawnDelay: Record<Difficulty, number> = {
  easy: 1250,
  medium: 950,
  hard: 720,
}

function loadConfig(): GameConfig {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (!stored) return defaultConfig
    return { ...defaultConfig, ...JSON.parse(stored) }
  } catch {
    return defaultConfig
  }
}

function saveConfig(config: GameConfig) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
}

function makeDeck(config: GameConfig): BubbleTemplate[] {
  const correct = config.correctPairs.map((item) => ({ ...item, type: 'correct' as const }))
  const distractors = config.distractors.map((item) => ({ ...item, type: 'distractor' as const }))
  const deck: BubbleTemplate[] = []
  const max = Math.max(correct.length, distractors.length)

  for (let index = 0; index < max; index += 1) {
    if (correct[index]) deck.push(correct[index])
    if (distractors[index]) deck.push(distractors[index])
  }

  return deck
}

function createFallingBubble(item: BubbleTemplate, index: number, config: GameConfig): FallingBubble {
  const lane = index % 5
  const x = 24 + lane * 13 + ((index * 7) % 5)
  const size = 88 + ((index * 11) % 24)

  return {
    ...item,
    runId: `${item.type}-${item.id}-${index}`,
    x: Math.min(x, 86),
    y: -4,
    size,
    speed: difficultySpeed[config.difficulty] + ((index * 3) % 5),
    color: palette[index % palette.length],
    status: 'falling',
  }
}

function pairsToText(pairs: WordPair[]) {
  return pairs.map((item) => `${item.english} ${item.chinese}`).join('\n')
}

function textToPairs(text: string, prefix: string): WordPair[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [english = '', ...rest] = line.split(/\s+/)
      return {
        id: `${prefix}-${english}-${index}`,
        english,
        chinese: rest.join(' ') || '未填写',
      }
    })
}

function SamAvatar() {
  return (
    <div className="sam-card" aria-label="Sam">
      <div className="sam-head">
        <span className="sam-hair hair-a" />
        <span className="sam-hair hair-b" />
        <span className="sam-ear left" />
        <span className="sam-ear right" />
        <span className="sam-eye left" />
        <span className="sam-eye right" />
        <span className="sam-glasses" />
        <span className="sam-smile" />
      </div>
      <div className="sam-body">
        <span className="sam-collar" />
        <span className="sam-shirt white" />
        <span className="sam-shirt red" />
      </div>
      <div className="basketball" />
      <strong>Sam</strong>
      <small>漏点会给 Sam 加分</small>
    </div>
  )
}

function StudentAvatar() {
  return (
    <div className="student-card" aria-label="student">
      <div className="student-face">
        <span className="student-hair" />
        <span className="student-eye left" />
        <span className="student-eye right" />
        <span className="student-smile" />
      </div>
      <div className="student-body" />
      <strong>学生</strong>
      <small>连击拿满分</small>
    </div>
  )
}

function getSamLine(view: View, combo: number, lastMistake: string, progress: number) {
  if (view === 'start') return 'Sam 已准备好出题。'
  if (view === 'countdown') return '看清英文和中文，再出手。'
  if (lastMistake) return lastMistake
  if (combo >= 5) return '连击很稳，继续保持。'
  if (combo >= 2) return '不错，先判断词义再点击。'
  if (progress >= 80) return '快完成了，别被相近词干扰。'
  if (view === 'result') return '看复盘，把错词再过一遍。'
  return '优先点确定的正确配对。'
}

function App() {
  const [config, setConfig] = useState<GameConfig>(() => loadConfig())
  const [draftCorrect, setDraftCorrect] = useState(() => pairsToText(config.correctPairs))
  const [draftDistractors, setDraftDistractors] = useState(() => pairsToText(config.distractors))
  const [view, setView] = useState<View>('start')
  const [countdownCue, setCountdownCue] = useState<'READY' | 'GO'>('READY')
  const [timeLeft, setTimeLeft] = useState(config.duration)
  const [studentScore, setStudentScore] = useState(0)
  const [samScore, setSamScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [bestCombo, setBestCombo] = useState(0)
  const [selectedCorrect, setSelectedCorrect] = useState<string[]>([])
  const [activeBubbles, setActiveBubbles] = useState<FallingBubble[]>([])
  const [floatingTexts, setFloatingTexts] = useState<FloatingText[]>([])
  const [learningLog, setLearningLog] = useState<LearningLog[]>([])
  const [lastMistake, setLastMistake] = useState('')
  const spawnIndexRef = useRef(0)
  const floatingIdRef = useRef(0)

  const deck = useMemo(() => makeDeck(config), [config])
  const maxScore = config.correctPairs.length * 10
  const progress = Math.round((selectedCorrect.length / Math.max(config.correctPairs.length, 1)) * 100)
  const stars = studentScore === maxScore ? 3 : studentScore >= maxScore * 0.7 ? 2 : studentScore > 0 ? 1 : 0
  const samLine = getSamLine(view, combo, lastMistake, progress)
  const missedCount = learningLog.filter((item) => item.reason === 'missed').length
  const wrongCount = learningLog.filter((item) => item.reason === 'wrong').length
  const remainingTargets = config.correctPairs.filter((item) => !selectedCorrect.includes(item.id))
  const duelTotal = Math.max(studentScore + samScore, 1)
  const studentShare = Math.round((studentScore / duelTotal) * 100)

  useEffect(() => {
    if (view !== 'countdown') return

    const readyTimer = window.setTimeout(() => setCountdownCue('GO'), 850)
    const goTimer = window.setTimeout(() => setView('game'), 1450)

    return () => {
      window.clearTimeout(readyTimer)
      window.clearTimeout(goTimer)
    }
  }, [view])

  useEffect(() => {
    if (view !== 'game') return

    const timer = window.setInterval(() => {
      setTimeLeft((current) => {
        if (current <= 1) {
          setView('result')
          return 0
        }

        return current - 1
      })
    }, 1000)

    return () => window.clearInterval(timer)
  }, [view])

  useEffect(() => {
    if (view !== 'game') return

    const firstSpawn = window.setTimeout(() => {
      if (spawnIndexRef.current !== 0) return
      const firstItem = deck[0]
      if (!firstItem) return

      setActiveBubbles((current) => [...current, createFallingBubble(firstItem, 0, config)])
      spawnIndexRef.current = 1
    }, 0)

    const spawner = window.setInterval(() => {
      const nextItem = deck[spawnIndexRef.current]
      if (!nextItem) return

      setActiveBubbles((current) => [
        ...current,
        createFallingBubble(nextItem, spawnIndexRef.current, config),
      ])
      spawnIndexRef.current += 1
    }, spawnDelay[config.difficulty])

    return () => {
      window.clearTimeout(firstSpawn)
      window.clearInterval(spawner)
    }
  }, [config, deck, view])

  useEffect(() => {
    if (view !== 'game') return

    const ticker = window.setInterval(() => {
      setActiveBubbles((current) => {
        const next: FallingBubble[] = []

        current.forEach((bubble) => {
          if (bubble.status !== 'falling') {
            next.push(bubble)
            return
          }

          const moved = { ...bubble, y: bubble.y + bubble.speed * 0.05 }

          if (moved.y > 112) {
            if (moved.type === 'correct') {
              setSamScore((score) => score + 10)
              setCombo(0)
              setLastMistake('漏掉正确项，Sam +10')
              setLearningLog((log) => [
                ...log,
                {
                  id: `${moved.runId}-missed`,
                  english: moved.english,
                  chinese: moved.chinese,
                  reason: 'missed',
                },
              ])
              addFloatingText('Sam +10', moved.x, 88, 'bad')
            }
            return
          }

          next.push(moved)
        })

        return next
      })
    }, 50)

    return () => window.clearInterval(ticker)
  }, [view])

  useEffect(() => {
    if (view !== 'game') return
    if (spawnIndexRef.current < deck.length) return
    if (activeBubbles.some((bubble) => bubble.status === 'falling')) return

    const resultTimer = window.setTimeout(() => setView('result'), 700)
    return () => window.clearTimeout(resultTimer)
  }, [activeBubbles, deck.length, view])

  function addFloatingText(text: string, x: number, y: number, tone: FloatingText['tone']) {
    floatingIdRef.current += 1
    const id = `${text}-${floatingIdRef.current}`
    setFloatingTexts((current) => [...current, { id, text, x, y, tone }])
    window.setTimeout(() => {
      setFloatingTexts((current) => current.filter((item) => item.id !== id))
    }, 900)
  }

  function startGame(nextConfig = config) {
    if (nextConfig !== config) setConfig(nextConfig)
    spawnIndexRef.current = 0
    setTimeLeft(nextConfig.duration)
    setStudentScore(0)
    setSamScore(0)
    setCombo(0)
    setBestCombo(0)
    setSelectedCorrect([])
    setActiveBubbles([])
    setFloatingTexts([])
    setLearningLog([])
    setLastMistake('')
    setCountdownCue('READY')
    setView('countdown')
  }

  function startWeakPractice() {
    const weakEnglish = Array.from(new Set(learningLog.map((item) => item.english)))
    const weakCorrect = config.correctPairs.filter((item) => weakEnglish.includes(item.english))
    const weakDistractors = config.distractors.filter((item) => weakEnglish.includes(item.english))
    const nextCorrect = weakCorrect.length > 0 ? weakCorrect : config.correctPairs.slice(0, 3)
    const nextDistractors = weakDistractors.length > 0 ? weakDistractors : config.distractors.slice(0, nextCorrect.length)

    startGame({
      ...config,
      duration: Math.max(20, nextCorrect.length * 9),
      correctPairs: nextCorrect,
      distractors: nextDistractors,
    })
  }

  function handleBubbleClick(bubble: FallingBubble) {
    if (bubble.status !== 'falling' || view !== 'game') return

    if (bubble.type === 'correct') {
      const nextCombo = combo + 1
      const nextCorrectCount = selectedCorrect.length + 1
      setActiveBubbles((current) =>
        current.map((item) => (item.runId === bubble.runId ? { ...item, status: 'good' } : item)),
      )
      setSelectedCorrect((current) => [...current, bubble.id])
      setStudentScore((current) => current + 10)
      setCombo(nextCombo)
      setBestCombo((current) => Math.max(current, nextCombo))
      addFloatingText('+10', bubble.x, bubble.y, 'good')
      if (nextCombo >= 2) addFloatingText(`Combox ${nextCombo}`, 11, 12, 'combo')

      window.setTimeout(() => {
        setActiveBubbles((current) => current.filter((item) => item.runId !== bubble.runId))
      }, 260)
      if (nextCorrectCount >= config.correctPairs.length) {
        window.setTimeout(() => setView('result'), 420)
      }
      return
    }

    setActiveBubbles((current) =>
      current.map((item) => (item.runId === bubble.runId ? { ...item, status: 'bad' } : item)),
    )
    setStudentScore((current) => Math.max(0, current - 5))
    setSamScore((current) => current + 5)
    setCombo(0)
    setLastMistake('点到干扰项，学生 -5，Sam +5')
    setLearningLog((log) => [
      ...log,
      {
        id: `${bubble.runId}-wrong`,
        english: bubble.english,
        chinese: bubble.chinese,
        reason: 'wrong',
      },
    ])
    addFloatingText('-5', bubble.x, bubble.y, 'bad')

    window.setTimeout(() => {
      setActiveBubbles((current) => current.filter((item) => item.runId !== bubble.runId))
    }, 680)
  }

  function applyConfig() {
    const nextConfig = {
      ...config,
      correctPairs: textToPairs(draftCorrect, 'correct'),
      distractors: textToPairs(draftDistractors, 'distractor'),
    }
    setConfig(nextConfig)
    saveConfig(nextConfig)
    setView('start')
  }

  function resetConfig() {
    setConfig(defaultConfig)
    setDraftCorrect(pairsToText(defaultConfig.correctPairs))
    setDraftDistractors(pairsToText(defaultConfig.distractors))
    saveConfig(defaultConfig)
  }

  return (
    <main className="app-shell">
      <header className="top-bar">
        <button className="icon-button" type="button" onClick={() => setView('start')} aria-label="返回首页">
          <Sparkles size={19} />
        </button>
        <div>
          <strong>单词配对</strong>
          <span>Sam 人机练习</span>
        </div>
        <button className="icon-button" type="button" onClick={() => setView('config')} aria-label="配置">
          <Settings size={19} />
        </button>
      </header>

      {view === 'config' ? (
        <section className="config-panel">
          <div className="panel-heading">
            <h1>配置页面</h1>
            <p>每行一个词组，格式为：英文 中文。正确项必须全部点中才可能满分。</p>
          </div>

          <div className="config-grid">
            <label>
              游戏难度
              <select
                value={config.difficulty}
                onChange={(event) => setConfig({ ...config, difficulty: event.target.value as Difficulty })}
              >
                <option value="easy">简单</option>
                <option value="medium">中等</option>
                <option value="hard">困难</option>
              </select>
            </label>
            <label>
              游戏时长
              <input
                type="number"
                min="15"
                max="180"
                value={config.duration}
                onChange={(event) => setConfig({ ...config, duration: Number(event.target.value) })}
              />
            </label>
          </div>

          <div className="word-editor">
            <label>
              正确项 {textToPairs(draftCorrect, 'correct').length}/20
              <textarea value={draftCorrect} onChange={(event) => setDraftCorrect(event.target.value)} />
            </label>
            <label>
              干扰项 {textToPairs(draftDistractors, 'distractor').length}/20
              <textarea value={draftDistractors} onChange={(event) => setDraftDistractors(event.target.value)} />
            </label>
          </div>

          <div className="action-row">
            <button className="secondary-button" type="button" onClick={resetConfig}>
              <RotateCcw size={18} />
              重置
            </button>
            <button className="primary-button" type="button" onClick={applyConfig}>
              <Save size={18} />
              保存配置
            </button>
          </div>
        </section>
      ) : (
        <section className="game-stage">
          <div className="score-board left">
            <Star size={24} fill="currentColor" />
            <span>Sam</span>
            <strong>{samScore}</strong>
          </div>
          <div className="score-board right">
            <Star size={24} fill="currentColor" />
            <span>学生</span>
            <strong>{studentScore}</strong>
          </div>

          <div className="title-ribbon">
            <h1>单词配对</h1>
            <div className="timer">
              <Clock3 size={18} />
              {timeLeft.toString().padStart(2, '0')} 秒
            </div>
            <div className="duel-meter" aria-label="学生和 Sam 的得分比例">
              <span style={{ width: `${studentShare}%` }} />
            </div>
          </div>

          <div className="play-field">
            <SamAvatar />
            <div className="midline" />
            <StudentAvatar />
            <div className="sam-speech">{samLine}</div>
            <div className="mission-strip">
              <span>正确 {selectedCorrect.length}/{config.correctPairs.length}</span>
              <span>漏点 {missedCount}</span>
              <span>错点 {wrongCount}</span>
              <span>最高连击 {bestCombo}</span>
            </div>
            <div className="target-rail">
              {remainingTargets.slice(0, 4).map((item) => (
                <span key={item.id}>
                  <strong>{item.english}</strong>
                  {item.chinese}
                </span>
              ))}
            </div>

            {combo >= 2 && view === 'game' && <div className="combo-label">Combox {combo}</div>}

            {view === 'countdown' && <div className={`countdown-cue ${countdownCue.toLowerCase()}`}>{countdownCue}</div>}

            {view === 'game' &&
              activeBubbles.map((bubble) => (
                <button
                  key={bubble.runId}
                  type="button"
                  className={`word-bubble ${bubble.color} ${bubble.status}`}
                  style={{
                    left: `${bubble.x}%`,
                    top: `${bubble.y}%`,
                    width: bubble.size,
                    height: bubble.size,
                  }}
                  onClick={() => handleBubbleClick(bubble)}
                  disabled={bubble.status !== 'falling'}
                >
                  {bubble.status === 'good' && (
                    <span className="burst-ring" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                  <span>{bubble.english}</span>
                  <strong>{bubble.chinese}</strong>
                </button>
              ))}

            {floatingTexts.map((item) => (
              <div
                key={item.id}
                className={`floating-text ${item.tone}`}
                style={{ left: `${item.x}%`, top: `${item.y}%` }}
              >
                {item.text}
              </div>
            ))}
          </div>

          {view === 'start' && (
            <div className="modal-card">
              <h2>单词配对</h2>
              <p>圆球会从上方落下。点中正确配对 +10，点错干扰项 -5。</p>
              <div className="start-stats">
                <span>正确项 {config.correctPairs.length}</span>
                <span>干扰项 {config.distractors.length}</span>
                <span>{config.duration} 秒</span>
              </div>
              <div className="stars muted">
                {[0, 1, 2].map((item) => (
                  <Star key={item} size={30} fill="currentColor" />
                ))}
              </div>
              <button className="play-button" type="button" onClick={() => startGame()}>
                <Play size={24} fill="currentColor" />
              </button>
            </div>
          )}

          {view === 'result' && (
            <div className="modal-card">
              <h2>练习完成</h2>
              <p>
                学生 {studentScore}/{maxScore}，Sam {samScore}，正确项完成 {progress}%，最高连击 {bestCombo}
              </p>
              <div className="stars">
                {[0, 1, 2].map((item) => (
                  <Star key={item} className={item < stars ? 'active' : ''} size={32} fill="currentColor" />
                ))}
              </div>
              {learningLog.length > 0 && (
                <div className="review-list">
                  {learningLog.slice(0, 5).map((item) => (
                    <span key={item.id}>
                      {item.english} - {item.chinese}
                      <small>{item.reason === 'missed' ? '漏点' : '干扰'}</small>
                    </span>
                  ))}
                </div>
              )}
              <div className="result-actions">
                <button className="secondary-button" type="button" onClick={() => setView('config')}>
                  <Settings size={18} />
                  配置
                </button>
                {learningLog.length > 0 && (
                  <button className="secondary-button" type="button" onClick={startWeakPractice}>
                    <RotateCcw size={18} />
                    错词再练
                  </button>
                )}
                <button className="primary-button" type="button" onClick={() => startGame()}>
                  <Check size={18} />
                  再来一次
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      <div className="toast" aria-live="polite">
        {lastMistake && (
          <>
            <X size={18} />
            {lastMistake}
          </>
        )}
      </div>
    </main>
  )
}

export default App

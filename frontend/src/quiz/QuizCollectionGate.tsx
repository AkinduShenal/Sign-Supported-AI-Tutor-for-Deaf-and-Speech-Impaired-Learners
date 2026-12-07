import { useEffect, useState } from 'react'
import { CollectionBackdrop } from '../components/CollectionBackdrop'
import { validateStudentCode } from '../game/collectionIdentity'
import { openQuizCollectionStore } from './collectionStore'
import { QuizCollectionExport } from './QuizCollectionExport'
import type { PendingQuizWrites } from './pendingQuizWrites'
import { QuizExperience } from './QuizAssessment'
import '../CollectionPanel.css'
import './quizCollection.css'
import { readLearningContext, restoreQuizContext, selectLearningStudent } from '../learningContext'

export function QuizCollectionGate({ onContinue, onContinueToGame }: { onContinue?: () => void; onContinueToGame?: () => void }) {
  const [store, setStore] = useState<PendingQuizWrites | null>(null)
  const [locked, setLocked] = useState(false)
  const [code, setCode] = useState(() => {
    try { return readLearningContext()?.studentId ?? '' } catch { return '' }
  })
  const [active, setActive] = useState<string | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState(() => navigator.locks ? '' : 'Use current Chrome or Edge for Quiz collection.')
  const [, render] = useState(0)

  useEffect(() => {
    if (!navigator.locks) return
    let cancelled = false
    const controller = new AbortController()
    let release: (() => void) | undefined
    let unsubscribe: (() => void) | undefined
    const waiting = window.setTimeout(() => { if (!cancelled) setError('Waiting for another Quiz collection tab.') }, 1000)
    void navigator.locks.request('quiz-school-collection-v1', { signal: controller.signal }, async () => {
      window.clearTimeout(waiting)
      if (cancelled) return
      try {
        const opened = openQuizCollectionStore()
        unsubscribe = opened.subscribe(() => render(value => value + 1))
        setStore(opened); setLocked(true); setError('')
        await new Promise<void>(resolve => { release = resolve })
      } catch (cause) { setError(cause instanceof Error ? cause.message : 'Browser storage is unavailable.') }
    }).catch(cause => { if (!cancelled) setError(String(cause)) })
    return () => { cancelled = true; window.clearTimeout(waiting); controller.abort(); unsubscribe?.(); release?.() }
  }, [])

  const rows = store?.openSessions() ?? []
  const pending = rows.some(row => store!.status(`QUIZ-${row.request.client_session_id}`) !== 'Saved')
  const fatal = store?.fatalError

  useEffect(() => {
    if (!locked || !store) return
    const warn = (event: BeforeUnloadEvent) => {
      if (store.openSessions().length) { event.preventDefault(); event.returnValue = '' }
    }
    const online = () => {
      if (active && store.openSessions().some(row => store.status(`QUIZ-${row.request.client_session_id}`) !== 'Saved')) void recover()
    }
    const navigation = (event: MouseEvent) => {
      if ((event.target as Element).closest('.app-navigation button') && store.openSessions().length) {
        event.preventDefault(); event.stopPropagation(); setError('End the Quiz collection before changing modules.')
      }
    }
    window.addEventListener('beforeunload', warn)
    window.addEventListener('online', online)
    document.addEventListener('click', navigation, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      window.removeEventListener('online', online)
      document.removeEventListener('click', navigation, true)
    }
  // The browser online event uses this learner's recovery action.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, locked, store])

  function choose() {
    try {
      const selected = validateStudentCode(code)
      if (rows.some(row => row.request.student_id !== selected)) throw new Error('Recover and close the previous learner’s Quiz before switching codes.')
      const existing = rows.find(row => row.request.student_id === selected)
      if (existing) {
        restoreQuizContext({ studentId: selected,
          learningCycleId: existing.request.learning_cycle_id,
          quizSessionId: `QUIZ-${existing.request.client_session_id}` })
      } else selectLearningStudent(selected)
      setActive(selected); setError('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Invalid learner code') }
  }

  async function recover() {
    if (!store || !active) return
    setBusy(true)
    try {
      for (const row of store.openSessions().filter(item => item.request.student_id === active)) {
        await store.flush(`QUIZ-${row.request.client_session_id}`)
      }
      setRevision(value => value + 1)
    } finally { setBusy(false) }
  }

  function close() {
    if (!store) return
    try {
      if (pending) throw new Error('Recover all pending Quiz evidence before switching.')
      for (const row of rows) store.close(`QUIZ-${row.request.client_session_id}`)
      setActive(null); setCode(''); setConfirmed(false); setError(''); setRevision(value => value + 1)
      return true
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not end collection'); return false }
  }

  function continueFromQuiz(sessionId: string, navigate: () => void) {
    if (!store || !active || pending || busy) return
    try {
      const row = store.session(sessionId)
      const open = store.openSessions()
      if (fatal || row.closed || row.request.student_id !== active || !row.completed
        || row.question_ids.length !== 10 || row.responses.length !== row.question_ids.length
        || row.responses.some(response => !response.saved)
        || open.length !== 1 || `QUIZ-${open[0].request.client_session_id}` !== sessionId
        || store.status(sessionId) !== 'Saved') {
        throw new Error('Complete and save all Quiz answers before continuing.')
      }
      store.close(sessionId)
      setError('')
      navigate()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not continue.')
    }
  }

  return <div className="quiz-collection-shell">
    <section className="collection-gate quiz-collection-gate" aria-labelledby="quiz-collection-title">
      <header>
        <h2 id="quiz-collection-title">Researcher Quiz collection</h2>
        <p className="collection-gate__help" id="quiz-collection-help">Use the approved code roster. Do not enter learner names.</p>
      </header>
      {!active ? <form onSubmit={event => { event.preventDefault(); choose() }}>
        <label htmlFor="quiz-student-code">Assigned learner code</label>
        <input id="quiz-student-code" aria-describedby="quiz-collection-help" value={code} onChange={event => setCode(event.target.value)}
          placeholder="STU_001" maxLength={10} autoComplete="off" disabled={!locked || !!fatal} />
        <button type="submit" disabled={!locked || !!fatal}>Set learner</button>
      </form> : <p className="collection-gate__active">Active learner: <strong data-testid="quiz-active-student">{active}</strong></p>}
      {(error || fatal) && <p role="alert">{fatal || error}</p>}
      {rows.map(row => {
        const sessionId = `QUIZ-${row.request.client_session_id}`
        const status = store!.status(sessionId)
        const savedResponses = row.responses.filter(item => item.saved).length

        return <div className="collection-session" key={sessionId}>
          <div className="collection-session__header">
            <p className="collection-session__learner"><strong>{row.request.student_id}</strong></p>
            <strong className="collection-session__status" data-status={status}>{status}</strong>
          </div>
          <p className="collection-session__id">Quiz session <code>{sessionId}</code></p>
          <ul className="collection-session__details" role="list">
            <li><strong>{savedResponses}/{row.question_ids.length}</strong> saved responses</li>
            <li>{row.completed ? 'Assessment Complete' : 'Assessment Incomplete'}</li>
          </ul>
          {row.error && <p role="alert">{row.error}</p>}
        </div>
      })}
      {rows.length > 0 && <div className="collection-actions">
        <div className="collection-actions__buttons">
          <button type="button" onClick={() => void recover()} disabled={!active || !pending || busy || !!fatal}>Retry / Recover Quiz evidence</button>
        </div>
        <div className="collection-actions__end">
          <label><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} disabled={!active} /> <span>I am ending this collection. An unfinished Quiz remains incomplete.</span></label>
          <button type="button" onClick={close} disabled={!active || !confirmed || pending || busy || !!fatal}>End collection / switch learner</button>
        </div>
      </div>}
      {active && rows.length === 0 && <button type="button" onClick={close}>Switch learner</button>}
      <QuizCollectionExport disabled={!locked || pending || busy || !!fatal} />
    </section>
    {!active && <CollectionBackdrop />}
    {active && store && !fatal && <QuizExperience key={`${active}-${revision}`} studentCode={active} store={store}
      onContinue={onContinue ? sessionId => continueFromQuiz(sessionId, onContinue) : undefined}
      onContinueToGame={onContinueToGame ? sessionId => continueFromQuiz(sessionId, onContinueToGame) : undefined} />}
  </div>
}

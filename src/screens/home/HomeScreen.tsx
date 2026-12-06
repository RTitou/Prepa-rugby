import { Link } from 'react-router'
import Icon from '../../components/Icon'
import Sparkline from '../../components/Sparkline'
import { useMorningWellness, useObjectives, useProfile, useRecordsAnalysis, useTargetViews, useUncelebratedTargets, useWeekPlan } from '../../data/hooks'
import { formatTargetValue, markCelebrated, subjectLabel } from '../../data/targetViews'
import { programWeek } from '../../engine/season'
import WeekendMatch from '../shared/WeekendMatch'
import { todayLocal } from '../../data/ids'
import { diffDays, mondayOf } from '../../engine/dates'
import { formatRaceTime } from '../../engine/objectives/pace'
import { pilotRace } from '../../engine/objectives/periodize'
import { RACE_PHASE_LABELS } from '../../reference/objectives/phases'
import { raceKindLabel } from '../../types/objective'
import { totalScore } from '../../engine/load/wellnessScore'
import { DAY_KIND_LABEL, dateLong, dayMonthShort, dayTone, weekdayShort } from '../../lib/format'
import { formatRecordValue } from '../../lib/numbers'
import BackupReminder from './BackupReminder'
import InjuryBanners from '../injuries/InjuryNotices'
import type { DayPlan, PlanReason } from '../../types/plan'

/** Raisons d'adaptation (ressenti, charge, blessure) du jour : celles de la séance puis du jour, sans doublon. */
function adaptationReasons(day: DayPlan): PlanReason[] {
  const all = [...(day.session?.reasons ?? []), ...day.reasons].filter((r) => r.source === 'ressenti' || r.source === 'charge' || r.source === 'blessure')
  return all.filter((r, i) => all.findIndex((o) => o.code === r.code && o.text === r.text) === i)
}

function Adaptation({ reasons }: { reasons: PlanReason[] }) {
  if (reasons.length === 0) return null
  return (
    <div className="banner banner--info adaptation" role="note" aria-label="Adaptation de ta séance">
      <strong>Séance adaptée</strong>
      <ul className="adaptation__list">
        {reasons.map((r) => (
          <li key={r.code + r.text}>{r.text}</li>
        ))}
      </ul>
    </div>
  )
}

/** Frise des 7 jours de la semaine, raccourci vers l'écran Semaine. */
function WeekStrip({ days, today }: { days: DayPlan[]; today: string }) {
  return (
    <Link className="week-strip" to="/semaine" aria-label="Voir ma semaine">
      {days.map((d) => {
        const isToday = d.date === today
        const done = d.session?.status === 'faite'
        const label = `${weekdayShort(d.date)} : ${DAY_KIND_LABEL[d.kind]}${done ? ', faite' : ''}${isToday ? ", aujourd'hui" : ''}`
        return (
          <span
            key={d.date}
            className={`week-strip__day week-strip__day--${dayTone(d.kind)}${isToday ? ' week-strip__day--today' : ''}`}
            title={label}
          >
            <span aria-hidden="true">{weekdayShort(d.date).charAt(0)}</span>
            <span className="week-strip__bar" />
            <span className="week-strip__done" aria-hidden="true">
              {done ? '✓' : ''}
            </span>
            <span className="visually-hidden">{label}</span>
          </span>
        )
      })}
    </Link>
  )
}

function TodayCard({ day }: { day: DayPlan | undefined }) {
  if (!day) return <p className="muted">Aucune séance prévue aujourd’hui.</p>
  const session = day.session
  if (!session) {
    const label = DAY_KIND_LABEL[day.kind]
    return (
      <>
        <p className="card__title">{label}</p>
        <p className="muted">
          {day.kind === 'match' ? 'Bon match !' : day.kind === 'epreuve' ? 'Bonne course !' : day.kind.startsWith('club') ? 'Pas de séance en plus aujourd’hui.' : 'Aucune séance prévue aujourd’hui.'}
        </p>
        {day.reasons.slice(0, 2).map((r) => (
          <p key={r.code} className="reason">
            ⓘ {r.text}
          </p>
        ))}
      </>
    )
  }
  const done = session.status === 'faite'
  const adaptation = adaptationReasons(day)
  const others = session.reasons.filter((r) => !adaptation.includes(r)).slice(0, 2)
  return (
    <>
      <p className="card__title">{session.title}</p>
      <p className="meta">
        <Icon name="clock" size={16} />
        {session.durationMin} min{session.optional ? ' · facultative' : ''}
      </p>
      {done ? <p className="done-mark">Séance faite ✓</p> : null}
      <Link className={done ? 'btn btn--ghost' : 'btn'} to={`/seance/${session.id}`}>
        {done ? 'Revoir la séance' : 'Commencer'}
      </Link>
      <Adaptation reasons={adaptation} />
      {others.map((r) => (
        <p key={r.code} className="reason">
          ⓘ {r.text}
        </p>
      ))}
    </>
  )
}

function WellnessCard({ today }: { today: string }) {
  const morning = useMorningWellness(today)
  return (
    <section className="card" aria-labelledby="h-ressenti">
      <h2 id="h-ressenti" className="eyebrow">
        Ressenti du jour
      </h2>
      {morning ? (
        <>
          <p className="stat">
            {totalScore(morning.scores)}
            <span className="stat__unit">/25</span>
          </p>
          <p className="done-mark">Ressenti enregistré ✓</p>
          <Link className="text-link" to="/ressenti">
            Modifier
          </Link>
        </>
      ) : (
        <>
          <p className="stat">
            –<span className="stat__unit">/25</span>
          </p>
          <p className="reason">Quelques questions pour adapter ta semaine.</p>
          <Link className="btn btn--small" to="/ressenti">
            Remplir · 30 s
          </Link>
        </>
      )}
    </section>
  )
}

function ProgressionCard() {
  const analysis = useRecordsAnalysis()
  const last = analysis?.series[0]
  return (
    <section className="card" aria-labelledby="h-progression">
      <h2 id="h-progression" className="eyebrow">
        Progression
      </h2>
      {last ? (
        <>
          <p className="reason">
            Dernier record : {last.label} ({dayMonthShort(last.latest.date)})
          </p>
          <p className="stat">{formatRecordValue(last.latest.value, last.latest.unit, last.latest.reps)}</p>
          <Sparkline values={last.curve} label={`Courbe ${last.label}`} lowerIsBetter={last.lowerIsBetter} />
          {analysis?.orientation ? <p className="reason">Point faible : {analysis.orientation.weakness}, séances orientées.</p> : null}
        </>
      ) : (
        <p className="reason">Ajoute un record pour voir ta courbe de progression.</p>
      )}
      <Link className="text-link" to="/records">
        Mes records
      </Link>
    </section>
  )
}

/** Compte à rebours de l'épreuve qui pilote la semaine ; rien quand aucune épreuve n'est en préparation. */
function RaceCountdown({ today, days }: { today: string; days: DayPlan[] | undefined }) {
  const objectives = useObjectives(today)
  const pilot = objectives ? pilotRace(mondayOf(today), objectives) : null
  if (!pilot) return null
  const left = diffDays(today, pilot.race.date)
  const name = pilot.race.name ?? raceKindLabel(pilot.race.kind)
  const runs = (days ?? []).filter((d) => d.session?.kind === 'course' && d.session.slot !== 'epreuve').length
  return (
    <section className="card race-countdown" aria-labelledby="h-epreuve">
      <h2 id="h-epreuve" className="eyebrow">
        <span className="session-kind-icon">
          <Icon name="run" size={18} />
        </span>
        {name}
      </h2>
      <p className="race-countdown__days">{left === 0 ? 'C’est aujourd’hui !' : `Dans ${left} jour${left > 1 ? 's' : ''}`}</p>
      <p className="meta">
        {[
          `Phase ${RACE_PHASE_LABELS[pilot.phase].toLowerCase()}`,
          `${runs} séance${runs > 1 ? 's' : ''} de course cette semaine`,
          pilot.race.targetTimeSec !== null ? `objectif ${formatRaceTime(pilot.race.targetTimeSec)}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </section>
  )
}

/** Bandeau affiché une seule fois quand un résultat atteint un objectif chiffré. */
function TargetReachedBanner() {
  const reached = useUncelebratedTargets()
  if (!reached || reached.length === 0) return null
  return (
    <section className="banner banner--info target-reached" role="status" aria-label="Objectif atteint">
      <p>
        <strong>Objectif atteint !</strong> {reached.map((t) => subjectLabel(t.subject)).join(', ')}. Bravo, c’est le fruit de tes séances.
      </p>
      <div className="form-actions">
        <Link className="btn btn--small" to="/records">
          Me fixer le suivant
        </Link>
        <button type="button" className="btn btn--ghost btn--small" onClick={() => void markCelebrated(reached.map((t) => t.id))}>
          Merci !
        </button>
      </div>
    </section>
  )
}

/** Les objectifs chiffrés en cours les plus proches de l'échéance (trois au plus). */
function TargetsCard() {
  const views = useTargetViews()
  const active = (views ?? []).filter((v) => v.target.achievedAt === null).slice(0, 3)
  if (active.length === 0) return null
  return (
    <section className="card" aria-labelledby="h-tes-objectifs">
      <h2 id="h-tes-objectifs" className="eyebrow">
        Tes objectifs
      </h2>
      <ul className="target-summary">
        {active.map((v) => (
          <li key={v.target.id}>
            <span>
              {v.label} · {formatTargetValue(v.target.subject, v.target.targetValue, v.bodyweightKg)}
            </span>
            <div className="progress" role="progressbar" aria-label={`Progression : ${v.label}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v.progress.percent}>
              <span className="progress__bar" style={{ width: `${v.progress.percent}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <Link className="text-link" to="/records">
        Mes objectifs
      </Link>
    </section>
  )
}

export default function HomeScreen() {
  const today = todayLocal()
  const { loading, plan } = useWeekPlan(mondayOf(today))
  const day = plan?.days.find((d) => d.date === today)
  const profile = useProfile()
  const offseasonWeek = profile ? programWeek(profile.trainingPhase, mondayOf(today)) : null

  return (
    <section className="screen">
      <h1>Accueil</h1>
      <p className="muted">
        Bonjour · {dateLong(today)}
        {day?.mdLabel ? ` · ${day.mdLabel}` : ''}
      </p>
      {offseasonWeek !== null ? (
        <p className="banner banner--info phase-banner" role="status">
          Intersaison · semaine {offseasonWeek} sur 9
        </p>
      ) : null}
      {plan ? <WeekStrip days={plan.days} today={today} /> : null}
      <WeekendMatch weekStart={mondayOf(today)} />
      <TargetReachedBanner />
      <RaceCountdown today={today} days={plan?.days} />
      <TargetsCard />
      <InjuryBanners />
      <BackupReminder />
      <section className="card card--hero" aria-labelledby="h-seance-jour">
        <h2 id="h-seance-jour" className="eyebrow">
          Séance du jour
        </h2>
        {loading ? <p className="muted">Préparation de ta semaine…</p> : <TodayCard day={day} />}
        <Link className="text-link" to="/blessures">
          <Icon name="bandage" size={18} />
          Déclarer une blessure
        </Link>
      </section>
      <div className="stat-grid">
        <WellnessCard today={today} />
        <ProgressionCard />
      </div>
    </section>
  )
}

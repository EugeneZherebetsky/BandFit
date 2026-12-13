import { COOL_DOWN, EQUIPMENT, HARDER_STEPS, PHASES, SAFETY, SWAP_TABLE, WARM_UP } from '../data/program'
import { Icon } from '../components/Icon'
import { weekInfo } from '../lib/progress'
import { useStore } from '../lib/store'

export function GuideView() {
  const { settings } = useStore()
  const info = weekInfo(settings.programStart)

  return (
    <div className="page" id="page-guide">
      <header className="page-head">
        <div>
          <span className="eyebrow">Reference</span>
          <h1>Training guide</h1>
          <p>Everything from the Full-Body Resistance Band Workout guide.</p>
        </div>
      </header>

      <section className="card card-pad stack">
        <h2>How bands work</h2>
        <p className="prose">
          Free weights rely on gravity. A band’s tension grows as it stretches, so each rep is hardest at the end of the movement. Control both halves of every
          rep: lift with intent, return over 2–3 seconds, and never let the band snap back.
        </p>
        <div className="callout callout-info">
          <Icon name="info" />
          <span>
            <b>Reading the cards:</b> dark orange = main muscles worked · light orange = supporting muscles · circles 1 and 2 = start and finish · blue arrow =
            direction · green line = the band.
          </span>
        </div>
      </section>

      <section className="section">
        <h2>What you need</h2>
        <div className="card list">
          {EQUIPMENT.map((item) => (
            <div className="list-item" key={item}>
              <Icon name="check" style={{ color: 'var(--band)', flex: 'none' }} />
              <span className="small">{item}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>8-week progression</h2>
        <div className="card">
          {Object.values(PHASES).map((p) => (
            <div className="phase-tile" key={p.id} data-current={info.phase.id === p.id}>
              <div>
                <b>Wk {p.weeks}</b>
                <div style={{ fontWeight: 800 }}>{p.name}</div>
              </div>
              <p className="small" style={{ color: 'var(--ink-2)' }}>
                {p.what}
              </p>
            </div>
          ))}
        </div>

        <div className="card card-pad stack">
          <h3>Making an exercise harder</h3>
          <p className="tiny muted">From the smallest change to the biggest:</p>
          <ol className="steps-list">
            {HARDER_STEPS.map((s) => (
              <li key={s.title}>
                <span>
                  <b>{s.title}:</b> {s.text}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section">
        <h2>Swap-ins</h2>
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Situation</th>
                <th>Swap this</th>
                <th>For this</th>
              </tr>
            </thead>
            <tbody>
              {SWAP_TABLE.map((row, i) => (
                <tr key={i}>
                  <td style={{ fontWeight: 650 }}>{row.situation}</td>
                  <td className="muted">{row.swap}</td>
                  <td>{row.forThis}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <h2>Warm-up &amp; cool-down</h2>
        <div className="card card-pad stack">
          <h3>Warm-up · 5 min</h3>
          <table className="set-table">
            <tbody>
              {WARM_UP.map((x) => (
                <tr key={x.name}>
                  <td>{x.name}</td>
                  <td className="muted num">{x.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card card-pad stack">
          <h3>Cool-down · 5 min</h3>
          <table className="set-table">
            <tbody>
              {COOL_DOWN.map((x) => (
                <tr key={x.name}>
                  <td>{x.name}</td>
                  <td className="muted num">{x.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="tiny muted">Ease into each stretch until you feel mild tension. It should never feel painful.</p>
        </div>
      </section>

      <section className="section">
        <h2>Form &amp; safety</h2>
        <div className="card list">
          {SAFETY.map((rule) => (
            <div className="list-item" key={rule.title} style={{ alignItems: 'flex-start' }}>
              <Icon name="shield" style={{ color: 'var(--band)', flex: 'none', marginTop: 2 }} />
              <div>
                <div style={{ fontWeight: 700 }}>{rule.title}</div>
                <div className="small muted">{rule.text}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="callout callout-warn">
          <Icon name="alert" />
          <span>
            A burning feeling in the muscle is normal. Sharp or joint pain is not: stop that exercise and use a swap-in. If you have an injury, a health
            condition or are returning after a long break, check with a doctor or physiotherapist before starting.
          </span>
        </div>
      </section>
    </div>
  )
}

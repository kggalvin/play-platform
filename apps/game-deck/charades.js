// The stage only sends actions. Its private view, turn order, score and clock
// come from the authenticated room service.
export function mountCharades({element, submit, video}) {
  const stage = document.createElement('section')
  stage.className = 'charades'
  stage.innerHTML = `
    <div class="ch-page">
      <h1>Charades</h1>
      <div class="ch-layout">
        <section class="ch-cast" aria-label="Video room"></section>
        <section class="ch-board">
          <div class="ch-line"><span data-ctl="turn"></span><span data-ctl="clock"></span></div>
          <h2 aria-live="polite" data-ctl="prompt"></h2>
          <p data-ctl="rule"></p>
          <form data-ctl="guesser" hidden>
            <input data-ctl="guess" placeholder="Your guess" aria-label="Your guess" required maxlength="100" autocomplete="off">
            <button>Send</button>
          </form>
          <button data-ctl="next" class="ch-primary" hidden>Start round</button>
          <button data-ctl="ready" hidden>Take a seat</button>
          <div data-ctl="scores"></div>
          <button data-ctl="pass" hidden>Pass</button>
          <details data-ctl="director" hidden>
            <summary>Director</summary>
            <form data-ctl="settings">
              <label>Seconds per round
                <input data-ctl="duration" type="number" min="10" max="300" step="1" required value="60">
              </label>
              <button data-ctl="pace" type="button" hidden></button>
              <div class="ch-assist">
                <input data-ctl="theme" placeholder="Setting, e.g. a pirate ship" maxlength="34" aria-label="Prompt setting" autocomplete="off">
                <button data-ctl="suggest" type="button">AI draft</button>
                <small>On this device · about 94 MB on first use.</small>
                <p data-ctl="draft" role="status"></p>
              </div>
              <label>Replace prompts
                <textarea data-ctl="deck" rows="3" maxlength="800" placeholder="One per line. Leave blank to keep this deck."></textarea>
              </label>
              <div class="ch-deck"><span data-ctl="size"></span>
                <button type="button" data-ctl="reset">Restore originals</button>
              </div>
              <button>Apply to next round</button>
            </form>
            <button data-ctl="end" hidden>End round without points</button>
          </details>
          <p data-ctl="status" role="status"></p>
        </section>
      </div>
    </div>`
  const $ = name => stage.querySelector('[data-ctl="' + name + '"]')
  stage.querySelector('.ch-cast').append(video)
  element.append(stage)

  let room, scene, pending = false, disposed = false, remaining = 0, tried = -1
  let editing = false, scoreKey = ''
  const isActor = () => room.me === scene.actor
  const name = id => room.players.find(player => player.id === id)?.name ?? 'Former player'

  async function act(type, payload = {}, success) {
    if (pending || disposed) return
    pending = true
    $('status').textContent = ''
    stage.setAttribute('aria-busy', 'true')
    try {
      await submit(type, {turn: scene.turn, ...payload})
      if (!disposed) success?.()
    } catch (error) {
      if (!disposed) $('status').textContent = error.message
    } finally {
      pending = false
      stage.removeAttribute('aria-busy')
    }
  }

  $('next').onclick = () => act('next')
  $('ready').onclick = () => act('ready')
  $('pass').onclick = () => act('pass')
  $('end').onclick = () => act('end')
  $('guesser').onsubmit = event => {
    event.preventDefault()
    const text = $('guess').value
    act('guess', {text}, () => {
      if ($('guess').value === text) $('guess').value = ''
    })
  }
  $('settings').oninput = () => { editing = true }
  const stopDraft = directorDrafts($)
  $('pace').onclick = () => {
    $('duration').value = $('pace').value
    editing = true
    $('duration').focus()
  }
  function direct(prompts) {
    const seconds = $('duration').valueAsNumber
    act('direct', {seconds, prompts}, () => {
      stopDraft()
      editing = false
      $('deck').value = ''
      $('status').textContent = 'Saved for the next round.'
    })
  }
  $('reset').onclick = () => {
    if ($('duration').reportValidity()) direct([])
  }
  $('settings').onsubmit = event => {
    event.preventDefault()
    const lines = $('deck').value.split(/\n/).map(line => line.trim()).filter(Boolean)
    direct(lines.length ? lines : undefined)
  }

  function tick() {
    if (!scene || scene.phase !== 'playing') return
    const seconds = Math.max(0, Math.ceil((remaining - performance.now() - 1) / 1000))
    $('clock').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
    $('clock').classList.toggle('ch-last', seconds < 10)
  }
  const timer = setInterval(tick, 200)

  function scoreboard() {
    const key = JSON.stringify([scene.turn, scene.phase, scene.guesses, scene.players, room.players])
    if (key === scoreKey) return
    scoreKey = key
    const rows = scene.players.map(player => {
      const row = document.createElement('div')
      const who = document.createElement('b')
      who.textContent = player.id === room.me ? 'You' : name(player.id)
      const points = document.createElement('span')
      points.textContent = player.points + (player.points === 1 ? ' pt' : ' pts')
      row.append(who, points)
      if (scene.guesses[player.id]) {
        const guess = document.createElement('span')
        guess.textContent = scene.guesses[player.id]
        row.append(guess)
      }
      if (scene.phase === 'playing' && isActor() && player.id !== room.me) {
        const award = document.createElement('button')
        award.textContent = 'Award'
        award.setAttribute('aria-label', 'Award a point to ' + name(player.id))
        award.onclick = () => act('award', {playerId: player.id})
        row.append(award)
      }
      return row
    })
    $('scores').replaceChildren(...rows)
  }

  function update(next) {
    if (disposed || !next.scene) return
    if (scene && (scene.phase !== next.scene.phase || scene.turn !== next.scene.turn)) {
      $('guess').value = ''
      $('status').textContent = ''
    }
    room = next
    scene = next.scene
    const host = room.me === room.host
    const playing = scene.phase === 'playing'
    const seated = scene.players.some(p => p.id === room.me)
    const available = !playing && !seated && scene.players.length < 5
    const nextActor = scene.players[scene.turn % scene.players.length]?.id
    for (const tile of video.querySelectorAll('figure[data-id]')) {
      tile.classList.toggle('actor', tile.dataset.id === (playing ? scene.actor : nextActor))
    }
    $('turn').textContent = scene.turn ? 'Round ' + scene.turn : 'Ready to play'
    $('clock').classList.remove('ch-last')
    if (playing) {
      remaining = performance.now() + scene.deadline - scene.serverTime
      tick()
    } else {
      $('clock').textContent = scene.seconds + ' sec'
    }
    let title, rule
    if (playing) {
      if (isActor()) {
        title = scene.prompt
        rule = scene.players.length > 1 ? 'Act without speaking. Award a close guess or a spoken answer.' : 'Act without speaking. Pass to try another prompt.'
      } else {
        title = name(scene.actor) + ' is acting'
        rule = seated ? 'Say your guess or type it below.' : 'Watch this round. Seats open between turns.'
      }
    } else if (scene.phase === 'reveal') {
      title = scene.prompt
      rule = scene.winner ? name(scene.winner) + ' got it! A point each for actor and guesser.' : scene.reason + '. No points.'
    } else {
      title = nextActor ? (nextActor === room.me ? 'You act first' : name(nextActor) + ' acts first') : 'Take a seat'
      rule = 'One person acts in silence. Everyone else guesses.'
    }
    if (!playing && !host) rule += ' Waiting for the host.'
    if (!playing && !seated && !available) rule += ' Five seats are taken. You can watch.'
    if ($('prompt').textContent !== title) $('prompt').textContent = title
    $('rule').textContent = rule
    $('guesser').hidden = !playing || !seated || isActor()
    $('pass').hidden = !playing || !isActor()
    $('next').hidden = !host || playing || !nextActor
    $('next').textContent = scene.turn ? 'Next round · ' + (nextActor === room.me ? 'You act' : name(nextActor) + ' acts') : 'Start round'
    $('ready').hidden = !available
    $('director').hidden = !host
    $('end').hidden = !host || !playing
    const pace = scene.reason === 'Time is up' ? 10 : scene.winner ? -5 : 0
    const seconds = Math.min(300, Math.max(10, scene.seconds + pace))
    $('pace').hidden = scene.phase !== 'reveal' || seconds === scene.seconds
    $('pace').value = seconds
    $('pace').textContent = (pace > 0 ? 'Time ran out' : 'Solved') + ' · Try ' + seconds + ' sec'
    $('size').textContent = scene.deckSize + (scene.deckSize === 1 ? ' active prompt' : ' active prompts')
    if (!editing) $('duration').value = scene.seconds
    scoreboard()
    if (available && !pending && tried !== scene.turn) {
      tried = scene.turn
      act('ready')
    }
  }

  return {
    update,
    destroy() {
      disposed = true
      stopDraft()
      clearInterval(timer)
      for (const tile of video.querySelectorAll('figure.actor')) tile.classList.remove('actor')
      video.remove()
      stage.remove()
    }
  }
}

// The local model sees only the chosen setting. It can edit a draft in this
// browser, never call submit() or read the current prompt, guesses or names.
function directorDrafts($) {
  const theme = $('theme'), suggest = $('suggest'), draft = $('draft'), deck = $('deck')
  let request
  function stop() {
    request?.abort()
    request = null
    suggest.textContent = 'AI draft'
    draft.textContent = ''
    theme.disabled = false
  }
  $('director').ontoggle = () => { if (!$('director').open) stop() }
  theme.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault()
      suggest.click()
    }
  }
  suggest.onclick = async () => {
    if (request) return stop()
    request = new AbortController()
    const { signal } = request
    const setting = theme.value.trim()
    if (!setting) {
      stop()
      theme.focus()
      draft.textContent = 'Enter a setting to try.'
      return
    }
    theme.disabled = true
    suggest.textContent = 'Cancel'
    draft.textContent = 'Loading local model…'
    let model
    try {
      const { loadModel } = await import('/original/graphogram/conversation.js?v=jam1')
      model = await loadModel(signal)
      signal.throwIfAborted()
      draft.textContent = 'Drafting a gesture…'
      const instructions = [
        'Mime a simple physical task in each setting. One short action.',
        'Magic show: Pretend to pull a rabbit from a hat.',
        'Ice rink: Pretend to skate backwards.',
        'Opera: Pretend to sing with a mouth full of bread.',
        setting + ': Pretend to'
      ].join('\n')
      for (let attempt = 0; attempt < 2; attempt++) {
        const raw = await model.createCompletion(instructions, {
          abortSignal: signal, nPredict: 26, useCache: attempt > 0,
          sampling: { temp: .65 + attempt * .12, top_p: .9, penalty_repeat: 1.13 },
          onNewToken(_id, _piece, text, controls) {
            if (/[.!?\n]/.test(text)) controls.abortSignal()
          }
        })
        signal.throwIfAborted()
        const action = raw.trim().split(/[.!?,;\n]/)[0].trim()
        const line = setting + ' — ' + action
        if (line.length > 100 || action.split(/\s+/).length < 2 || !/^[a-z]/i.test(action) ||
            /\b(?:a|an|the|to|and|from|in|with|on|for|of)$/i.test(action) || deck.value.includes(line)) continue
        const value = [deck.value.trim(), line].filter(Boolean).join('\n')
        if (value.length > deck.maxLength) {
          draft.textContent = 'Make space in your draft first.'
          return
        }
        deck.value = value
        deck.dispatchEvent(new Event('input', { bubbles: true }))
        deck.scrollTop = deck.scrollHeight
        draft.textContent = 'Draft added below. Review before applying.'
        return
      }
      draft.textContent = 'No new action. Try another setting.'
    } catch {
      if (!signal.aborted) draft.textContent = 'Couldn’t draft locally. Try again or write your own.'
    } finally {
      if (!signal.aborted) {
        request = null
        theme.disabled = false
        suggest.textContent = 'AI draft'
      }
      if (model) await model.exit().catch(() => {})
    }
  }
  return stop
}

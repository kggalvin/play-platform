const drawings = {
  eye: `<path d="M3 25Q24 3 45 25Q24 44 3 25Z M5 19Q24 0 43 19
    M24 9V4 M16 10L14 6 M32 10L34 6 M9 14L6 11 M39 14L42 11
    M24 35V40 M16 34L14 38 M32 34L34 38"/>
    <circle cx="24" cy="24.5" r="9.5"/>
    <circle cx="24" cy="24.5" r="5.6" fill="currentColor"/>
    <circle cx="26.5" cy="22" r="1.9" fill="white" stroke="none"/>`,
  star: `<path d="M24 2L28 16L39 9L32 20L46 24L32 28L39 39L28 32L24 46
    L20 32L9 39L16 28L2 24L16 20L9 9L20 16Z"/>
    <path fill="currentColor" stroke="none" d="M24 24V2L28 16L39 9L24 24H46L32 28L39 39
    L24 24V46L20 32L9 39L24 24H2L16 20L9 9Z"/>
    <circle cx="24" cy="24" r="5.5" fill="white"/><circle cx="24" cy="24" r="2" fill="currentColor"/>`,
  orbit: `<circle cx="24" cy="24" r="14"/>
    <path d="M20 11C32 12 41 25 32 35 M15 14C27 12 38 30 27 37 M12 19C23 13 35 30 22 38"/>
    <g transform="rotate(-32 24 24)"><path fill="white" d="M10 21C-14 26 62 28 38 21V18
    C68 32-20 32 10 18Z"/><path d="M12 16Q24 13 36 16"/></g>
    <circle cx="9" cy="11" r="2.7" fill="currentColor"/><path d="M40 33V41 M36 37H44"/>`,
}

export function icon(kind) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  for (const [name, value] of Object.entries({
    viewBox:'0 0 48 48', width:'1.6em', height:'1.6em', 'aria-hidden':'true',
    fill:'none', stroke:'currentColor', 'stroke-width':'1.55', 'stroke-linejoin':'round', 'stroke-linecap':'round'
  })) svg.setAttribute(name, value)
  svg.innerHTML = Object.hasOwn(drawings, kind) ? drawings[kind] : drawings.eye
  return svg
}

const styles = {
  curious: 'Ask a curious follow-up about one detail.',
  dry: 'Use dry humor.',
  bold: 'Offer a bold next move.'
}

export function friendPanel(container, { onChange = () => {} } = {}) {
  container.innerHTML = `<div class="deck-friend">
    <button type="button" class="friend-create">Make an AI friend</button>
    <div class="friend-editor" hidden>
      <div class="friend-heading">
        <strong>AI friend</strong>
        <button type="button" class="friend-remove">Remove</button>
      </div>
      <div class="friend-fields">
        <label>Name<input class="friend-name" aria-label="Friend name" maxlength="18" autocomplete="off" required></label>
        <label>Style<select class="friend-style" aria-label="Friend style">
          <option value="curious">Curious</option><option value="dry">Dry</option><option value="bold">Bold</option>
        </select></label>
      </div>
      <div class="friend-icons" role="group" aria-label="Friend symbol"></div>
      <button type="button" class="friend-toggle" aria-expanded="false">Try a chat</button>
      <div class="friend-chat" hidden>
        <small>Private on this device. First send downloads about 94 MB.</small>
        <input class="friend-context" maxlength="90" autocomplete="off" placeholder="Context (optional)" aria-label="Private chat context">
        <div class="friend-log" role="log" aria-label="Private chat"></div>
        <div class="friend-status" role="status"></div>
        <div class="friend-compose">
          <input class="friend-message" maxlength="180" autocomplete="off" placeholder="Message" aria-label="Message">
          <button type="button" class="friend-send" disabled>Send</button>
        </div>
      </div>
    </div>
  </div>`
  const el = name => container.querySelector('.friend-' + name)
  const name = el('name'), style = el('style'), toggle = el('toggle')
  const context = el('context'), message = el('message'), send = el('send')
  const log = el('log'), status = el('status')
  let symbol, chat

  function choose(kind) {
    symbol = Object.hasOwn(drawings, kind) ? kind : 'eye'
    for (const button of el('icons').children) button.setAttribute('aria-pressed', button.value === symbol)
  }
  for (const kind of Object.keys(drawings)) {
    const button = document.createElement('button')
    button.type = 'button'
    button.value = kind
    button.title = kind[0].toUpperCase() + kind.slice(1)
    button.setAttribute('aria-label', button.title)
    button.append(icon(kind))
    button.onclick = () => {
      if (symbol === kind) return
      choose(kind)
      onChange()
    }
    el('icons').append(button)
  }

  function get() {
    return el('editor').hidden ? null : { name: name.value.trim(), style: style.value, icon: symbol }
  }
  function set(friend) {
    close()
    el('create').hidden = !!friend
    el('editor').hidden = name.disabled = !friend
    name.value = friend?.name ?? ''
    style.value = Object.hasOwn(styles, friend?.style) ? friend.style : 'curious'
    choose(friend?.icon)
  }
  el('create').onclick = () => {
    set({ name: 'Vesper' })
    name.select()
    onChange()
  }
  el('remove').onclick = () => {
    set(null)
    el('create').focus()
    onChange()
  }
  name.oninput = style.onchange = () => {
    if (chat) close()
    onChange()
  }

  function close() {
    const old = chat
    chat = null
    if (old) {
      old.controller.abort()
      // Wllama owns a worker. Wait for any in-flight decoding to unwind.
      Promise.resolve(old.work).finally(() => old.model?.exit()).catch(() => {})
    }
    toggle.textContent = 'Try a chat'
    toggle.setAttribute('aria-expanded', 'false')
    el('chat').hidden = true
    context.value = message.value = status.textContent = ''
    context.disabled = message.disabled = false
    send.disabled = true
    log.replaceChildren()
  }
  toggle.onclick = () => {
    if (chat) return close()
    if (!get()?.name) return name.focus()
    chat = { controller: new AbortController(), history: [] }
    toggle.textContent = 'Close chat'
    toggle.setAttribute('aria-expanded', 'true')
    el('chat').hidden = false
    message.focus()
  }
  function line(speaker, text) {
    const row = document.createElement('div'), who = document.createElement('strong')
    who.textContent = speaker
    row.append(who, ' ', text)
    log.append(row)
    log.scrollTop = log.scrollHeight
  }

  async function reply(turn, text) {
    const { signal } = turn.controller
    const friend = get()
    try {
      if (!turn.model) {
        status.textContent = 'Loading on-device chat…'
        const { loadModel, spokenLine } = await import('/original/graphogram/conversation.js?v=jam1')
        signal.throwIfAborted()
        turn.model = await loadModel(signal)
        turn.spokenLine = spokenLine
        signal.throwIfAborted()
      }
      status.textContent = 'Thinking…'
      const direction = `You are ${friend.name}, a friendly chat partner. Reply directly in one short sentence. ${styles[friend.style]}`
      const subject = context.value.trim()
      const raw = await turn.model.createChatCompletion([
        { role: 'system', content: direction },
        ...turn.history,
        { role: 'user', content: subject ? `${subject}\n${text}` : text }
      ], {
        abortSignal: signal, nPredict: 46, useCache: !!turn.history.length,
        sampling: { temp: .61, top_p: .9, penalty_repeat: 1.12 },
        onNewToken(_id, _piece, reply, controls) {
          if (reply.length > 14 && /[.!?]["”]?$/.test(reply)) controls.abortSignal()
        }
      })
      signal.throwIfAborted()
      const answer = turn.spokenLine(raw, 150)
      if (!answer) throw Error('Empty reply')
      turn.history = [{ role: 'user', content: text }, { role: 'assistant', content: answer }]
      line(friend.name, answer)
      status.textContent = ''
    } catch {
      if (signal.aborted) return
      status.textContent = turn.model ? 'No reply. Try a shorter message.' : 'Couldn’t load local chat. Try again.'
      message.value = text
    } finally {
      if (!signal.aborted) {
        context.disabled = message.disabled = false
        send.disabled = !message.value.trim()
        message.focus()
      }
    }
  }
  message.oninput = () => { send.disabled = !message.value.trim() }
  message.onkeydown = context.onkeydown = event => {
    if (event.key !== 'Enter' || event.isComposing) return
    event.preventDefault()
    if (event.target === context) message.focus()
    else send.click()
  }
  send.onclick = () => {
    const text = message.value.trim()
    if (!chat || !text || message.disabled) return
    message.value = ''
    context.disabled = message.disabled = send.disabled = true
    line('You', text)
    chat.work = reply(chat, text)
  }
  set(null)
  return { set, get, close }
}
